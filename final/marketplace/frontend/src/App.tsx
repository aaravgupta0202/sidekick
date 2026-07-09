import React, { useState, useEffect, useRef } from 'react';
import { Search, Star, ChevronRight, UploadCloud, LayoutGrid, Monitor, PlaySquare, Smartphone, Camera, PanelLeftDashed, X, User, CheckCircle2, AlertCircle } from 'lucide-react';
import { supabase } from './lib/supabase';
import './App.css';

type ToastState = { id: number; message: string; tone: 'success' | 'error' } | null;

// Types
interface Companion {
  id: string;
  package_id: string;
  name: string;
  author_id: string;
  author_name: string;
  description: string;
  downloads: number;
  rating: number;
  icon_type: string;
  gradient: string;
  images: string[];
}

const getIcon = (type: string) => {
  const props = { size: 32, className: "card-icon" };
  switch (type) {
    case 'monitor': return <Monitor {...props} className="card-icon text-purple" />;
    case 'camera': return <Camera {...props} className="card-icon text-rose" />;
    case 'smartphone': return <Smartphone {...props} className="card-icon text-emerald" />;
    case 'play': return <PlaySquare {...props} className="card-icon text-blue" />;
    default: return <LayoutGrid {...props} className="card-icon text-blue" />;
  }
};

export default function App() {
  const [searchQuery, setSearchQuery] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  
  const [companions, setCompanions] = useState<Companion[]>([]);
  const [user, setUser] = useState<any>(null);

  // Auth State
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isAuthLoading, setIsAuthLoading] = useState(false);
  
  // Upload State
  const [uploadName, setUploadName] = useState('');
  const [uploadDesc, setUploadDesc] = useState('');
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadImages, setUploadImages] = useState<File[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  // In-app toast — replaces native alert(), which renders as unstyled
  // browser chrome ("<site> says...") instead of matching the app.
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setToast({ id, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(t => (t?.id === id ? null : t));
    }, 2600);
  };

  useEffect(() => {
    fetchCompanions();
    
    // Check active session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });

    // Listen for auth changes
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const fetchCompanions = async () => {
    try {
      const { data, error } = await supabase.from('companions').select('*');
      if (error) throw error;
      setCompanions(data || []);
    } catch (e) {
      console.error('Failed to fetch companions:', e);
    }
  };

  const handleAuth = async (isSignUp: boolean) => {
    setIsAuthLoading(true);
    try {
      const { error } = isSignUp 
        ? await supabase.auth.signUp({ email, password })
        : await supabase.auth.signInWithPassword({ email, password });
        
      if (error) throw error;
      setShowAuthModal(false);
    } catch (e: any) {
      showToast(e.message, 'error');
    } finally {
      setIsAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const filteredCompanions = companions.filter(c => 
    c.name.toLowerCase().includes(searchQuery.toLowerCase()) || 
    (c.description && c.description.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  const handleDownload = async (companion: Companion) => {
    setDownloadingId(companion.id);
    try {
      // 1. Get the zip URL from Supabase Storage
      const { data } = supabase.storage.from('packages').getPublicUrl(companion.package_id + '.zip');
      
      // 2. Trigger install in Desktop Runtime
      const res = await fetch(`http://localhost:1421/install?id=${companion.package_id}&url=${encodeURIComponent(data.publicUrl)}`);
      
      if (res.ok) {
        showToast('Successfully installed to Desktop Runtime!', 'success');
        // Increment download count
        await supabase.rpc('increment_downloads', { row_id: companion.id });
      } else {
        showToast('Failed to install. Make sure Sidekick Desktop is running.', 'error');
      }
    } catch (e) {
      showToast('Cannot connect to Sidekick Desktop. Is it running?', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files).slice(0, 3);
      setUploadImages(files);
    }
  };

  const handleUploadSubmit = async () => {
    if (!user) {
      showToast('Please sign in to publish.', 'error');
      return;
    }
    if (!uploadName || !uploadFile) {
      showToast('Please provide a name and a .zip package.', 'error');
      return;
    }
    setIsUploading(true);
    
    try {
      const packageId = 'com.custom.' + Math.random().toString(36).substring(2, 9);
      
      // 1. Upload ZIP to Storage
      const { error: zipError } = await supabase.storage
        .from('packages')
        .upload(`${packageId}.zip`, uploadFile);
      if (zipError) throw zipError;

      // 2. Upload Images to Storage
      const imageUrls: string[] = [];
      for (let i = 0; i < uploadImages.length; i++) {
        const file = uploadImages[i];
        const extMatch = file.name.match(/\.[^.]+$/);
        const ext = extMatch ? extMatch[0] : '';
        const imagePath = `${packageId}_img${i}${ext}`;
        const { error: imgError } = await supabase.storage
          .from('images')
          .upload(imagePath, file);
          
        if (!imgError) {
          const { data } = supabase.storage.from('images').getPublicUrl(imagePath);
          imageUrls.push(data.publicUrl);
        }
      }

      // 3. Insert into Database
      const { error: dbError } = await supabase.from('companions').insert({
        package_id: packageId,
        name: uploadName,
        description: uploadDesc,
        author_id: user.id,
        author_name: user.email?.split('@')[0] || 'Unknown',
        images: imageUrls
      });
      if (dbError) throw dbError;

      showToast('Published successfully!', 'success');
      setShowUploadModal(false);
      setUploadName('');
      setUploadDesc('');
      setUploadFile(null);
      setUploadImages([]);
      fetchCompanions();

    } catch (e: any) {
      console.error(e);
      showToast(`Upload failed: ${e.message}`, 'error');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="marketplace-layout">
      {/* HEADER */}
      <header className="site-header">
        <div className="logo-area">
          <div className="logo-icon-wrapper">
            <PanelLeftDashed className="logo-icon" size={24} />
          </div>
          <h1>Sidekick <span>Marketplace</span></h1>
        </div>
        <nav className="header-nav">
          <button className="nav-link">Discover</button>
          
          {user ? (
            <>
              <button className="nav-link" onClick={handleSignOut}>Sign Out</button>
              <button className="btn-primary" onClick={() => setShowUploadModal(true)}>
                <UploadCloud size={18} /> Publish
              </button>
            </>
          ) : (
            <button className="btn-primary" onClick={() => setShowAuthModal(true)}>
              <User size={18} /> Sign In
            </button>
          )}
        </nav>
      </header>

      {/* HERO SECTION */}
      <section className="hero-section">
        <div className="hero-bg-glow"></div>
        <div className="hero-content">
          <h2 className="hero-title">Supercharge your Workspace</h2>
          <p className="hero-subtitle">Discover community-built Companions, or publish your own creations.</p>
          
          <div className="search-bar-wrapper">
            <Search className="search-icon" size={20} />
            <input 
              type="text" 
              className="search-input" 
              placeholder="Search for Media, OBS, Camera..." 
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      {/* GRID SECTION */}
      <main className="content-area">
        <div className="section-header">
          <h3>Featured Companions</h3>
          <button className="view-all">View All <ChevronRight size={16} /></button>
        </div>

        <div className="companion-grid">
          {filteredCompanions.map(companion => (
            <div key={companion.id} className="companion-card group">
              <div className="card-banner" style={{ background: companion.gradient }}>
                <div className="card-icon-container">
                  {getIcon(companion.icon_type)}
                </div>
              </div>
              <div className="card-content">
                <h4 className="card-title">{companion.name}</h4>
                <div className="card-author">by {companion.author_name}</div>
                <p className="card-desc">{companion.description}</p>
                
                {/* Images Preview */}
                {companion.images && companion.images.length > 0 && (
                  <div className="flex gap-2 mt-3 overflow-hidden">
                    {companion.images.map((img, idx) => (
                      <img key={idx} src={img} alt="preview" className="w-12 h-12 rounded object-cover border border-white/10" />
                    ))}
                  </div>
                )}
                
                <div className="card-footer">
                  <div className="stats">
                    <span className="stat-item"><Star size={14} fill="currentColor" className="text-purple"/> {companion.rating}</span>
                    <span className="stat-item">{companion.downloads} DLs</span>
                  </div>
                  <button 
                    className="btn-primary"
                    onClick={() => handleDownload(companion)}
                    disabled={downloadingId === companion.id}
                  >
                    {downloadingId === companion.id ? '...' : 'Install'}
                  </button>
                </div>
              </div>
            </div>
          ))}
          {filteredCompanions.length === 0 && (
            <div className="empty-state">
              <p>No companions found matching "{searchQuery}"</p>
            </div>
          )}
        </div>
      </main>

      {/* AUTH MODAL */}
      {showAuthModal && (
        <div className="modal-overlay">
          <div className="modal-backdrop" onClick={() => setShowAuthModal(false)}></div>
          <div className="modal-content animate-in" style={{ maxWidth: 400 }}>
            <button className="modal-close" onClick={() => setShowAuthModal(false)}>
              <X size={20} />
            </button>
            <div className="modal-header">
              <h3>Welcome to Sidekick</h3>
              <p>Sign in to download and publish companions.</p>
            </div>
            <div className="modal-body">
              <div className="form-group mt-4">
                <label>Email</label>
                <input type="email" className="form-input" value={email} onChange={e => setEmail(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Password</label>
                <input type="password" className="form-input" value={password} onChange={e => setPassword(e.target.value)} />
              </div>
            </div>
            <div className="modal-footer flex-col gap-2">
              <button className="btn-primary w-full" onClick={() => handleAuth(false)} disabled={isAuthLoading}>
                {isAuthLoading ? '...' : 'Sign In'}
              </button>
              <button className="btn-secondary w-full" onClick={() => handleAuth(true)} disabled={isAuthLoading}>
                Create Account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* UPLOAD MODAL */}
      {showUploadModal && (
        <div className="modal-overlay">
          <div className="modal-backdrop" onClick={() => setShowUploadModal(false)}></div>
          <div className="modal-content animate-in">
            <button className="modal-close" onClick={() => setShowUploadModal(false)}>
              <X size={20} />
            </button>
            
            <div className="modal-header">
              <h3>Publish a Companion</h3>
              <p>Share your creation with the Sidekick community.</p>
            </div>

            <div className="modal-body">
              <div className="upload-dropzone">
                <UploadCloud size={32} className="dropzone-icon" />
                <h4>Select your .zip package</h4>
                <input 
                  type="file" 
                  accept=".zip" 
                  onChange={(e) => setUploadFile(e.target.files ? e.target.files[0] : null)}
                  style={{ marginTop: '16px' }}
                />
              </div>

              <div className="upload-dropzone mt-4">
                <Camera size={24} className="dropzone-icon" />
                <h4>Screenshots (Up to 3)</h4>
                <input 
                  type="file" 
                  accept="image/png, image/jpeg"
                  multiple
                  onChange={handleImageChange}
                  style={{ marginTop: '16px' }}
                />
                <p className="text-xs opacity-50 mt-2">{uploadImages.length} selected</p>
              </div>

              <div className="form-group mt-6">
                <label>Companion Name</label>
                <input type="text" placeholder="e.g., Ultimate Media Remote" className="form-input" value={uploadName} onChange={e => setUploadName(e.target.value)} />
              </div>
              <div className="form-group">
                <label>Description</label>
                <textarea placeholder="What does your companion do?" className="form-input" rows={3} value={uploadDesc} onChange={e => setUploadDesc(e.target.value)}></textarea>
              </div>
            </div>
            
            <div className="modal-footer">
              <button className="btn-text" onClick={() => setShowUploadModal(false)}>Cancel</button>
              <button className="btn-primary w-full" onClick={handleUploadSubmit} disabled={isUploading}>
                {isUploading ? 'Uploading...' : 'Submit to Marketplace'}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className={`toast toast-${toast.tone}`}>
          {toast.tone === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
          {toast.message}
        </div>
      )}
    </div>
  );
}
