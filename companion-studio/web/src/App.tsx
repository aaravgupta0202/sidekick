import React, { useState, useRef } from 'react';
import { Type, Square, ToggleLeft, LayoutGrid, SlidersHorizontal, PanelLeftDashed, Trash2, ChevronUp, ChevronDown, Code, FolderOpen, Save, FilePlus, Package, Copy, BarChart3, Bold, Italic, Palette, RotateCcw, Plus, X, Pencil, CheckCircle2, AlertCircle } from 'lucide-react';
import Editor from '@monaco-editor/react';
import JSZip from 'jszip';
import './App.css';

type ComponentType = 'Card' | 'Label' | 'Button' | 'Slider' | 'Grid' | 'Toggle' | 'ProgressBar';
type AppMode = 'designer' | 'logic';
type RibbonTab = 'File' | 'Home' | 'Insert' | 'Design';

interface Node {
  id: string;
  type: ComponentType;
  props: Record<string, any>;
  children?: Node[];
}

interface LogicFile {
  id: string;
  name: string;
  code: string;
}

type DialogState =
  | { kind: 'none' }
  | { kind: 'confirm'; title: string; message: string; danger?: boolean; confirmLabel?: string; onConfirm: () => void }
  | { kind: 'prompt'; title: string; message?: string; defaultValue: string; onConfirm: (value: string) => void };

type ToastState = { id: number; message: string; tone: 'success' | 'error' } | null;

const defaultLogicJs = `let isPlaying = false;
let trackIndex = 0;
let volume = 50;

function apply_intent(intent, value) {
    if (intent === "media.playPause") {
        isPlaying = !isPlaying;
        Sidekick.pressSystemKey("MediaPlayPause");
    }
}

function state() {
    return {
        isPlaying: isPlaying,
        volume: volume
    };
}
`;

const makeDefaultLogicFiles = (): LogicFile[] => [{ id: 'main', name: 'main.js', code: defaultLogicJs }];

export default function App() {
  const [mode, setMode] = useState<AppMode>('designer');
  const [logicFiles, setLogicFiles] = useState<LogicFile[]>(makeDefaultLogicFiles());
  const [activeLogicFileId, setActiveLogicFileId] = useState<string>('main');
  const [layout, setLayout] = useState<Node>({
    id: 'root',
    type: 'Card',
    props: { title: 'My Custom Companion' },
    children: []
  });

  const [selectedId, setSelectedId] = useState<string | null>('root');
  const [activeTab, setActiveTab] = useState<RibbonTab>('Home');

  // Project Management State
  const [fileHandle, setFileHandle] = useState<any>(null);
  const [fileName, setFileName] = useState<string>('Untitled');

  // In-app dialog/toast system — replaces native alert()/confirm()/prompt(),
  // which render as unstyled OS/browser chrome ("tauri.localhost says...")
  // instead of matching the app.
  const [dialog, setDialog] = useState<DialogState>({ kind: 'none' });
  const [promptValue, setPromptValue] = useState('');
  const [toast, setToast] = useState<ToastState>(null);
  const toastTimerRef = useRef<number | null>(null);

  const closeDialog = () => setDialog({ kind: 'none' });

  const showToast = (message: string, tone: 'success' | 'error' = 'success') => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    const id = Date.now();
    setToast({ id, message, tone });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(t => (t?.id === id ? null : t));
    }, 2600);
  };

  const showConfirm = (title: string, message: string, onConfirm: () => void, opts?: { danger?: boolean; confirmLabel?: string }) => {
    setDialog({ kind: 'confirm', title, message, onConfirm, danger: opts?.danger, confirmLabel: opts?.confirmLabel });
  };

  const showPrompt = (title: string, defaultValue: string, onConfirm: (value: string) => void, message?: string) => {
    setPromptValue(defaultValue);
    setDialog({ kind: 'prompt', title, message, defaultValue, onConfirm });
  };

  // The tab row doubles as the Designer/Logic mode switcher (matching how
  // Word/Excel/PowerPoint put different modes — Formulas, Animations, etc. —
  // as ribbon tabs rather than a separate control) — this is the single
  // source of truth for which tab looks "active".
  const displayTab: RibbonTab | 'Logic' = mode === 'logic' ? 'Logic' : activeTab;
  const goToTab = (tab: RibbonTab) => {
    setMode('designer');
    setActiveTab(tab);
  };

  const addComponent = (type: ComponentType) => {
    const newNode: Node = {
      id: `node_${Math.random().toString(36).substr(2, 6)}`,
      type,
      props: type === 'Label' ? { text: 'New Label', style: {} }
           : type === 'Button' ? { label: 'Action', style: {} }
           : type === 'Slider' ? { bind: 'state.value', style: {} }
           : type === 'Grid' ? { columns: 3, style: {} }
           : type === 'Toggle' ? { label: 'Enable', style: {} }
           : type === 'ProgressBar' ? { bind: 'state.value', style: {} }
           : { style: {} },
      children: type === 'Grid' ? [] : undefined
    };

    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      if (!newLayout.children) newLayout.children = [];

      if (selectedId && selectedId !== 'root') {
        const addToGrid = (nodes: Node[]): boolean => {
          for (let node of nodes) {
            if (node.id === selectedId && node.type === 'Grid') {
              if (!node.children) node.children = [];
              node.children.push(newNode);
              return true;
            }
            if (node.children && addToGrid(node.children)) return true;
          }
          return false;
        };
        const added = addToGrid(newLayout.children);
        if (!added) newLayout.children.push(newNode);
      } else {
        newLayout.children.push(newNode);
      }
      return newLayout;
    });
    setSelectedId(newNode.id);
  };

  const updateSelectedProps = (key: string, value: any) => {
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));

      if (selectedId === 'root') {
        newLayout.props[key] = value;
        return newLayout;
      }

      const updateNode = (nodes: Node[]) => {
        for (let node of nodes) {
          if (node.id === selectedId) {
            node.props[key] = value;
            return true;
          }
          if (node.children && updateNode(node.children)) return true;
        }
        return false;
      };

      updateNode(newLayout.children || []);
      return newLayout;
    });
  };

  const updateSelectedStyle = (key: string, value: any) => {
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      const updateNode = (nodes: Node[]) => {
        for (let node of nodes) {
          if (node.id === selectedId) {
            if (!node.props.style) node.props.style = {};
            node.props.style[key] = value;
            if (value === '') delete node.props.style[key];
            return true;
          }
          if (node.children && updateNode(node.children)) return true;
        }
        return false;
      };

      if (selectedId !== 'root') updateNode(newLayout.children || []);
      return newLayout;
    });
  };

  // Canvas-level (root Card) style updates bypass updateSelectedStyle's
  // "not root" guard on purpose — these are Design-tab-only controls, not
  // tied to whatever happens to be selected.
  const updateCanvasStyle = (key: string, value: any) => {
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      if (!newLayout.props.style) newLayout.props.style = {};
      if (value === '') {
        delete newLayout.props.style[key];
      } else {
        newLayout.props.style[key] = value;
      }
      return newLayout;
    });
  };

  const updateCanvasSize = (key: 'deviceWidth' | 'deviceHeight', value: number | '') => {
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      newLayout.props[key] = value;
      return newLayout;
    });
  };

  const deleteSelected = () => {
    if (selectedId === 'root') return;
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      const removeNode = (nodes: Node[]): boolean => {
        for (let i = 0; i < nodes.length; i++) {
          if (nodes[i].id === selectedId) {
            nodes.splice(i, 1);
            return true;
          }
          if (nodes[i].children && removeNode(nodes[i].children!)) return true;
        }
        return false;
      };
      removeNode(newLayout.children || []);
      return newLayout;
    });
    setSelectedId('root');
  };

  const duplicateSelected = () => {
    if (!selectedId || selectedId === 'root') return;
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      const reId = (node: Node) => {
        node.id = `node_${Math.random().toString(36).substr(2, 6)}`;
        if (node.children) node.children.forEach(reId);
      };
      const duplicateInList = (nodes: Node[]): boolean => {
        for (let i = 0; i < nodes.length; i++) {
          if (nodes[i].id === selectedId) {
            const clone: Node = JSON.parse(JSON.stringify(nodes[i]));
            reId(clone);
            nodes.splice(i + 1, 0, clone);
            return true;
          }
          if (nodes[i].children && duplicateInList(nodes[i].children!)) return true;
        }
        return false;
      };
      duplicateInList(newLayout.children || []);
      return newLayout;
    });
  };

  const moveSelected = (direction: 'up' | 'down') => {
    if (selectedId === 'root') return;
    setLayout(prev => {
      const newLayout = JSON.parse(JSON.stringify(prev));
      const moveNode = (nodes: Node[]): boolean => {
        for (let i = 0; i < nodes.length; i++) {
          if (nodes[i].id === selectedId) {
            if (direction === 'up' && i > 0) {
              const temp = nodes[i];
              nodes[i] = nodes[i-1];
              nodes[i-1] = temp;
            } else if (direction === 'down' && i < nodes.length - 1) {
              const temp = nodes[i];
              nodes[i] = nodes[i+1];
              nodes[i+1] = temp;
            }
            return true;
          }
          if (nodes[i].children && moveNode(nodes[i].children!)) return true;
        }
        return false;
      };
      moveNode(newLayout.children || []);
      return newLayout;
    });
  };

  // --- LOGIC FILES (multiple source files, concatenated into one logic.js at export) ---

  const getActiveLogicFile = (): LogicFile | undefined =>
    logicFiles.find(f => f.id === activeLogicFileId);

  const updateActiveLogicCode = (code: string) => {
    setLogicFiles(prev => prev.map(f => f.id === activeLogicFileId ? { ...f, code } : f));
  };

  const addLogicFile = () => {
    showPrompt('New Logic File', `file${logicFiles.length + 1}.js`, (name) => {
      if (!name) return;
      const id = `logic_${Math.random().toString(36).substr(2, 6)}`;
      setLogicFiles(prev => [...prev, { id, name, code: '' }]);
      setActiveLogicFileId(id);
    });
  };

  const renameLogicFile = (id: string) => {
    const target = logicFiles.find(f => f.id === id);
    if (!target) return;
    showPrompt('Rename File', target.name, (name) => {
      if (!name) return;
      setLogicFiles(prev => prev.map(f => f.id === id ? { ...f, name } : f));
    });
  };

  const deleteLogicFile = (id: string) => {
    if (logicFiles.length <= 1) {
      showToast('A Companion needs at least one logic file.', 'error');
      return;
    }
    showConfirm('Delete File', 'Delete this logic file? This cannot be undone.', () => {
      setLogicFiles(prev => {
        const next = prev.filter(f => f.id !== id);
        if (activeLogicFileId === id) setActiveLogicFileId(next[0].id);
        return next;
      });
    }, { danger: true, confirmLabel: 'Delete' });
  };

  // --- PROJECT MANAGEMENT (File System Access API) ---

  const newProject = () => {
    showConfirm('New Project', 'Create a new project? Any unsaved changes will be lost.', () => {
      setLayout({ id: 'root', type: 'Card', props: { title: 'Untitled' }, children: [] });
      setLogicFiles(makeDefaultLogicFiles());
      setActiveLogicFileId('main');
      setSelectedId('root');
      setFileHandle(null);
      setFileName('Untitled');
    });
  };

  const openProject = async () => {
    try {
      // @ts-ignore
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Sidekick Project', accept: { 'application/json': ['.skproj'] } }],
      });
      const file = await handle.getFile();
      const content = await file.text();
      const project = JSON.parse(content);

      if (project.layout && (project.logicFiles || project.logicCode)) {
        setLayout(project.layout);
        // Backward compat: older projects saved a single `logicCode` string
        // instead of the multi-file `logicFiles` array.
        const files: LogicFile[] = project.logicFiles && project.logicFiles.length > 0
          ? project.logicFiles
          : [{ id: 'main', name: 'main.js', code: project.logicCode }];
        setLogicFiles(files);
        setActiveLogicFileId(files[0].id);
        setFileHandle(handle);
        setFileName(file.name.replace('.skproj', ''));
        setSelectedId('root');
      } else {
        showToast('Invalid project file.', 'error');
      }
    } catch (e) {
      console.log('Open cancelled or failed', e);
    }
  };

  const saveProjectAs = async () => {
    try {
      // @ts-ignore
      const handle = await window.showSaveFilePicker({
        suggestedName: `${fileName}.skproj`,
        types: [{ description: 'Sidekick Project', accept: { 'application/json': ['.skproj'] } }],
      });
      setFileHandle(handle);
      setFileName(handle.name.replace('.skproj', ''));
      await writeToFile(handle);
    } catch (e) {
      console.log('Save As cancelled or failed', e);
    }
  };

  const saveProject = async () => {
    if (fileHandle) {
      await writeToFile(fileHandle);
    } else {
      await saveProjectAs();
    }
  };

  const writeToFile = async (handle: any) => {
    try {
      const writable = await handle.createWritable();
      const content = JSON.stringify({ layout, logicFiles }, null, 2);
      await writable.write(content);
      await writable.close();
      showToast('Project saved!', 'success');
    } catch (e) {
      showToast('Failed to save project.', 'error');
      console.error(e);
    }
  };

  const exportElement = async () => {
    const selected = getSelectedNode();
    if (!selected || selected.id === 'root') {
      showToast('Select an element (not the root Card) to save as a custom element.', 'error');
      return;
    }

    try {
      // @ts-ignore
      const handle = await window.showSaveFilePicker({
        suggestedName: `${selected.type}_Element.skelem`,
        types: [{ description: 'Sidekick Element', accept: { 'application/json': ['.skelem'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(selected, null, 2));
      await writable.close();
      showToast('Element saved successfully!', 'success');
    } catch (e) {
      console.log('Export Element cancelled', e);
    }
  };

  const importElement = async () => {
    try {
      // @ts-ignore
      const [handle] = await window.showOpenFilePicker({
        types: [{ description: 'Sidekick Element', accept: { 'application/json': ['.skelem'] } }],
      });
      const file = await handle.getFile();
      const content = await file.text();
      const elementNode: Node = JSON.parse(content);

      // Assign new IDs recursively to avoid collisions
      const reId = (node: Node) => {
        node.id = `node_${Math.random().toString(36).substr(2, 6)}`;
        if (node.children) node.children.forEach(reId);
      };
      reId(elementNode);

      // Insert it into current selection or root
      setLayout(prev => {
        const newLayout = JSON.parse(JSON.stringify(prev));
        const insertTarget = selectedId || 'root';

        const addToGrid = (nodes: Node[]): boolean => {
          for (let node of nodes) {
            if (node.id === insertTarget && node.type === 'Grid') {
              if (!node.children) node.children = [];
              node.children.push(elementNode);
              return true;
            }
            if (node.children && addToGrid(node.children)) return true;
          }
          return false;
        };

        if (insertTarget !== 'root') {
          const added = addToGrid(newLayout.children || []);
          if (!added) newLayout.children.push(elementNode);
        } else {
          newLayout.children.push(elementNode);
        }
        return newLayout;
      });
    } catch (e) {
      console.log('Import Element cancelled', e);
    }
  };

  const generateExport = async () => {
    const stripIds = (node: Node): any => {
      const { id, ...rest } = node;
      if (rest.children && rest.children.length > 0) {
        rest.children = rest.children.map(stripIds);
      } else {
        delete rest.children;
      }
      return rest;
    };

    const layoutJson = JSON.stringify(stripIds(layout), null, 2);

    // The runtime only loads a single logic.js — multiple Studio files are a
    // Studio-side convenience (organize by concern) concatenated in tab order
    // into one script. Only one file should define state()/apply_intent().
    const combinedLogic = logicFiles
      .map(f => `// ---- ${f.name} ----\n${f.code}`)
      .join('\n\n');

    // Field set matches companion-sdk/schema/manifest.schema.json — every
    // field here is `required` there (additionalProperties is false, so
    // `triggers` can't live in this file; it's its own triggers.json below).
    const manifest = {
      id: "com.custom." + Math.random().toString(36).substr(2, 6),
      name: layout.props.title || "Custom Companion",
      version: "1.0.0",
      sdkVersion: "1.0.0",
      requiresRuntime: ">=1.0.0",
      author: "Unknown",
      license: "UNLICENSED",
      verificationStatus: "unsigned",
    };

    const zip = new JSZip();
    zip.file('layout.json', layoutJson);
    zip.file('logic.js', combinedLogic);
    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file('triggers.json', JSON.stringify({ triggers: [{ type: "manual" }] }, null, 2));
    zip.file('capabilities.json', JSON.stringify({ required: [], optional: [] }, null, 2));
    zip.file('permissions.json', JSON.stringify({ permissions: [] }, null, 2));

    const content = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(content);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'companion-package.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const getSelectedNode = (nodes: Node[] = layout.children || []): Node | null => {
    if (selectedId === 'root') return layout;
    for (let node of nodes) {
      if (node.id === selectedId) return node;
      if (node.children) {
        const found = getSelectedNode(node.children);
        if (found) return found;
      }
    }
    return null;
  };

  const selectedNode = getSelectedNode();

  const renderCanvasNode = (node: Node) => {
    const isSelected = selectedId === node.id;
    const style = node.props.style || {};
    const cssStyle: React.CSSProperties = {
      color: style.color,
      backgroundColor: style.backgroundColor,
      fontSize: style.fontSize ? `${style.fontSize}px` : undefined,
      fontFamily: style.fontFamily,
      fontWeight: style.fontWeight,
      fontStyle: style.fontStyle,
      borderRadius: style.borderRadius ? `${style.borderRadius}px` : undefined,
      padding: style.padding ? `${style.padding}px` : undefined,
      opacity: style.opacity
    };

    if (node.type === 'Label') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-label ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          {node.props.text || (node.props.bind ? `{${node.props.bind}}` : 'Label')}
        </div>
      );
    }

    if (node.type === 'Button') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-button ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          {node.props.label || 'Button'}
        </div>
      );
    }

    if (node.type === 'Slider') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-slider-container ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          <div className="r-label" style={{marginBottom: '8px'}}>{node.props.label || 'Slider'}</div>
          <div className="r-slider-track" style={{ backgroundColor: style.color ? `${style.color}40` : undefined }}>
            <div className="r-slider-fill" style={{ backgroundColor: style.color }}></div>
            <div className="r-slider-thumb"></div>
          </div>
        </div>
      );
    }

    if (node.type === 'ProgressBar') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-progress-container ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          <div className="r-label" style={{marginBottom: '8px'}}>{node.props.bind ? `{${node.props.bind}}` : 'Progress Bar'}</div>
          <div className="r-progress-track" style={{ backgroundColor: style.color ? `${style.color}30` : undefined }}>
            <div className="r-progress-fill" style={{ backgroundColor: style.color }}></div>
          </div>
        </div>
      );
    }

    if (node.type === 'Grid') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-grid ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={{ gridTemplateColumns: `repeat(${node.props.columns || 3}, 1fr)`, ...cssStyle }}
        >
          {node.children?.length === 0 && <div className="r-label" style={{textAlign: 'center', opacity: 0.5}}>Select Grid and add items</div>}
          {node.children?.map(renderCanvasNode)}
        </div>
      );
    }

    if (node.type === 'Toggle') {
      return (
        <div
          key={node.id}
          className={`rendered-node r-toggle ${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          <span className="r-toggle-label">{node.props.label || 'Toggle'}</span>
          <div className="r-toggle-switch" style={{ backgroundColor: style.color }}>
            <div className="r-toggle-knob"></div>
          </div>
        </div>
      );
    }

    return null;
  };

  const isBold = selectedNode?.props.style?.fontWeight === 'bold';
  const isItalic = selectedNode?.props.style?.fontStyle === 'italic';

  // The device-frame bezel is sized to the canvas, not the other way around —
  // previously it stayed fixed at 400x800 while device-screen tried to grow
  // to the configured deviceWidth/Height, so anything wider than 400 got
  // clipped by the frame's overflow:hidden. Phone-style notch only makes
  // sense for roughly phone-shaped widths.
  const canvasWidth = Math.max(200, layout.props.deviceWidth || 380);
  const canvasHeight = Math.max(300, layout.props.deviceHeight || 780);
  const looksLikePhone = !layout.props.deviceWidth || layout.props.deviceWidth <= 480;

  return (
    <div className="studio-layout">
      {/* TITLE BAR — brand, quick-access save, filename, primary export CTA */}
      <div className="title-bar">
        <div className="brand">
          <div className="brand-icon"><PanelLeftDashed size={20} /></div>
          <div className="brand-text">
            <h1>Companion Studio</h1>
            <span className="brand-badge">PRO</span>
          </div>
        </div>

        <div className="quick-access">
          <button className="qa-btn" onClick={saveProject} title="Save (Ctrl+S)"><Save size={15} /></button>
          <span className="qa-filename">{fileName}.skproj</span>
        </div>

        <button className="btn-export" onClick={generateExport}>
          <Package size={16} /> Export Package (.zip)
        </button>
      </div>

      {/* RIBBON — one tab row for both content tabs and the Designer/Logic mode switch */}
      <div className="ribbon">
        <div className="ribbon-tabs">
          <button className={`ribbon-tab tab-file ${displayTab === 'File' ? 'active' : ''}`} onClick={() => goToTab('File')}>File</button>
          <button className={`ribbon-tab ${displayTab === 'Home' ? 'active' : ''}`} onClick={() => goToTab('Home')}>Home</button>
          <button className={`ribbon-tab ${displayTab === 'Insert' ? 'active' : ''}`} onClick={() => goToTab('Insert')}>Insert</button>
          <button className={`ribbon-tab ${displayTab === 'Design' ? 'active' : ''}`} onClick={() => goToTab('Design')}>Design</button>
          <button className={`ribbon-tab tab-logic ${displayTab === 'Logic' ? 'active' : ''}`} onClick={() => setMode('logic')}>
            <Code size={13} /> Logic (logic.js)
          </button>
        </div>

        {mode === 'designer' && (
          <div className="ribbon-panel">
            {activeTab === 'File' && (
              <div className="ribbon-group">
                <div className="ribbon-buttons">
                  <button className="comp-btn" onClick={newProject}><FilePlus size={18} /> New</button>
                  <button className="comp-btn" onClick={openProject}><FolderOpen size={18} /> Open</button>
                  <button className="comp-btn" onClick={saveProject}><Save size={18} /> Save</button>
                  <button className="comp-btn" onClick={saveProjectAs}><Copy size={18} /> Save As</button>
                </div>
                <span className="ribbon-label">Manage Project</span>
              </div>
            )}

            {activeTab === 'Home' && (
              <>
                <div className="ribbon-group">
                  <div className="ribbon-buttons">
                    <button className="comp-btn" onClick={duplicateSelected} disabled={!selectedId || selectedId === 'root'}><Copy size={18} /> Duplicate</button>
                    <button className="comp-btn" onClick={() => moveSelected('up')} disabled={selectedId === 'root'}><ChevronUp size={18} /> Move Up</button>
                    <button className="comp-btn" onClick={() => moveSelected('down')} disabled={selectedId === 'root'}><ChevronDown size={18} /> Move Down</button>
                    <button className="comp-btn danger" onClick={deleteSelected} disabled={selectedId === 'root'}><Trash2 size={18} /> Delete</button>
                  </div>
                  <span className="ribbon-label">Arrange</span>
                </div>

                <div className="ribbon-divider"></div>

                <div className="ribbon-group">
                  <div className="ribbon-buttons">
                    <button
                      className={`comp-btn small ${isBold ? 'toggled' : ''}`}
                      onClick={() => updateSelectedStyle('fontWeight', isBold ? 'normal' : 'bold')}
                      disabled={selectedId === 'root'}
                    >
                      <Bold size={16} /> Bold
                    </button>
                    <button
                      className={`comp-btn small ${isItalic ? 'toggled' : ''}`}
                      onClick={() => updateSelectedStyle('fontStyle', isItalic ? 'normal' : 'italic')}
                      disabled={selectedId === 'root'}
                    >
                      <Italic size={16} /> Italic
                    </button>
                  </div>
                  <span className="ribbon-label">Text</span>
                </div>
              </>
            )}

            {activeTab === 'Insert' && (
              <>
                <div className="ribbon-group">
                  <div className="ribbon-buttons">
                    <button className="comp-btn" onClick={() => addComponent('Label')}><Type size={18} /> Label</button>
                    <button className="comp-btn" onClick={() => addComponent('Button')}><Square size={18} /> Button</button>
                    <button className="comp-btn" onClick={() => addComponent('Slider')}><SlidersHorizontal size={18} /> Slider</button>
                    <button className="comp-btn" onClick={() => addComponent('Toggle')}><ToggleLeft size={18} /> Toggle</button>
                    <button className="comp-btn" onClick={() => addComponent('ProgressBar')}><BarChart3 size={18} /> Progress</button>
                    <button className="comp-btn" onClick={() => addComponent('Grid')}><LayoutGrid size={18} /> Grid Layout</button>
                  </div>
                  <span className="ribbon-label">Components</span>
                </div>

                <div className="ribbon-divider"></div>

                <div className="ribbon-group">
                  <div className="ribbon-buttons">
                    <button className="comp-btn import-btn" onClick={importElement}><FolderOpen size={18} /> Import (.skelem)</button>
                  </div>
                  <span className="ribbon-label">Library</span>
                </div>
              </>
            )}

            {activeTab === 'Design' && (
              <>
                <div className="ribbon-group">
                  <div className="ribbon-inputs">
                    <div className="ribbon-input-row">
                      <label>Width</label>
                      <input
                        type="number"
                        value={layout.props.deviceWidth || ''}
                        onChange={e => updateCanvasSize('deviceWidth', e.target.value ? parseInt(e.target.value) : '')}
                        placeholder="Auto"
                      />
                    </div>
                    <div className="ribbon-input-row">
                      <label>Height</label>
                      <input
                        type="number"
                        value={layout.props.deviceHeight || ''}
                        onChange={e => updateCanvasSize('deviceHeight', e.target.value ? parseInt(e.target.value) : '')}
                        placeholder="Auto"
                      />
                    </div>
                  </div>
                  <span className="ribbon-label">Canvas Size</span>
                </div>

                <div className="ribbon-divider"></div>

                <div className="ribbon-group">
                  <div className="ribbon-buttons">
                    <label className="comp-btn color-btn" title="Canvas Background">
                      <Palette size={18} />
                      Background
                      <input
                        type="color"
                        value={layout.props.style?.backgroundColor || '#0f172a'}
                        onChange={e => updateCanvasStyle('backgroundColor', e.target.value)}
                      />
                    </label>
                    <button className="comp-btn" onClick={() => updateCanvasStyle('backgroundColor', '')}>
                      <RotateCcw size={18} /> Reset
                    </button>
                  </div>
                  <span className="ribbon-label">Theme</span>
                </div>
              </>
            )}

            <div className="ribbon-spacer"></div>
            <div className="ribbon-hint">
              Select a Grid first to add components inside it.
            </div>
          </div>
        )}
      </div>

      {mode === 'designer' ? (
        <div className="studio-workspace-main">
          {/* MIDDLE: CANVAS */}
          <main className="canvas-area">
            <div
              className="device-frame"
              style={{ width: `${canvasWidth + 24}px`, height: `${canvasHeight + 24}px` }}
            >
              {looksLikePhone && <div className="notch"></div>}
              <div
                className={`device-screen ${selectedId === 'root' ? 'root-selected' : ''}`}
                onClick={() => setSelectedId('root')}
                style={{
                  paddingTop: looksLikePhone ? undefined : '20px',
                  backgroundColor: layout.props.style?.backgroundColor || undefined,
                }}
              >
                <div className="card-header">
                  <h2>{layout.props.title || 'Untitled Card'}</h2>
                </div>
                <div className="card-body">
                  {layout.children?.map(renderCanvasNode)}
                </div>
              </div>
            </div>
          </main>

          {/* RIGHT SIDEBAR: PROPERTIES */}
          <aside className="sidebar properties-panel">
            <h3>Properties</h3>
            {selectedNode ? (
              <div className="props-form">
                <div className="prop-header-actions">
                  <div className="prop-badge">Editing: {selectedNode.type}</div>
                  {selectedId !== 'root' && (
                    <div className="node-actions">
                      <button onClick={exportElement} title="Save as Custom Element (.skelem)"><Save size={16}/></button>
                      <button onClick={duplicateSelected} title="Duplicate"><Copy size={16}/></button>
                      <button onClick={() => moveSelected('up')} title="Move Up"><ChevronUp size={16}/></button>
                      <button onClick={() => moveSelected('down')} title="Move Down"><ChevronDown size={16}/></button>
                      <button onClick={deleteSelected} title="Delete" className="delete-btn"><Trash2 size={16}/></button>
                    </div>
                  )}
                </div>

                {/* Core Properties */}
                <div className="props-section">
                  <h4 className="prop-section-title">Core</h4>
                  {selectedNode.type === 'Card' && (
                    <>
                      <div className="prop-group">
                        <label className="prop-label">Card Title</label>
                        <input className="prop-input" type="text" value={selectedNode.props.title || ''} onChange={e => updateSelectedProps('title', e.target.value)} />
                      </div>
                      <p className="sidebar-hint">Canvas Width/Height moved to the Design tab.</p>
                    </>
                  )}

                  {(selectedNode.type === 'Label' || selectedNode.type === 'Button' || selectedNode.type === 'Toggle' || selectedNode.type === 'Slider') && (
                    <div className="prop-group">
                      <label className="prop-label">{selectedNode.type === 'Label' ? 'Text (Literal)' : 'Label'}</label>
                      <input className="prop-input" type="text" value={selectedNode.props.text || selectedNode.props.label || ''} onChange={e => updateSelectedProps(selectedNode.type === 'Label' ? 'text' : 'label', e.target.value)} placeholder="Enter text..."/>
                    </div>
                  )}

                  {(selectedNode.type === 'Label' || selectedNode.type === 'Slider' || selectedNode.type === 'Toggle' || selectedNode.type === 'ProgressBar') && (
                    <div className="prop-group">
                      <label className="prop-label">Bind to State Variable</label>
                      <input className="prop-input" type="text" value={selectedNode.props.bind || ''} onChange={e => updateSelectedProps('bind', e.target.value)} placeholder="e.g. state.trackName"/>
                    </div>
                  )}

                  {(selectedNode.type === 'Button' || selectedNode.type === 'Slider' || selectedNode.type === 'Toggle') && (
                    <div className="prop-group">
                      <label className="prop-label">Intent ID (On Interaction)</label>
                      <input className="prop-input" type="text" value={selectedNode.type === 'Button' ? selectedNode.props.onPress?.intent || '' : selectedNode.props.onChange?.intent || ''} onChange={e => {
                          const propName = selectedNode.type === 'Button' ? 'onPress' : 'onChange';
                          updateSelectedProps(propName, { intent: e.target.value });
                        }} placeholder="e.g. media.playPause"/>
                    </div>
                  )}

                  {selectedNode.type === 'Grid' && (
                    <div className="prop-group">
                      <label className="prop-label">Number of Columns</label>
                      <input className="prop-input" type="number" min="1" max="6" value={selectedNode.props.columns || 3} onChange={e => updateSelectedProps('columns', parseInt(e.target.value))} />
                    </div>
                  )}
                </div>

                {/* Appearance Properties */}
                {selectedId !== 'root' && (
                  <div className="props-section">
                    <h4 className="prop-section-title">Appearance</h4>
                    <div className="prop-group">
                      <label className="prop-label">Text / Primary Color</label>
                      <div className="color-field">
                        <input type="color" value={selectedNode.props.style?.color || '#ffffff'} onChange={e => updateSelectedStyle('color', e.target.value)} className="color-swatch"/>
                        <input className="prop-input" type="text" value={selectedNode.props.style?.color || ''} onChange={e => updateSelectedStyle('color', e.target.value)} placeholder="#FFFFFF"/>
                      </div>
                    </div>
                    <div className="prop-group">
                      <label className="prop-label">Background Color</label>
                      <div className="color-field">
                        <input type="color" value={selectedNode.props.style?.backgroundColor || '#2a2a2a'} onChange={e => updateSelectedStyle('backgroundColor', e.target.value)} className="color-swatch"/>
                        <input className="prop-input" type="text" value={selectedNode.props.style?.backgroundColor || ''} onChange={e => updateSelectedStyle('backgroundColor', e.target.value)} placeholder="#2A2A2A"/>
                      </div>
                    </div>
                    <div className="prop-group">
                      <label className="prop-label">Font Size (px)</label>
                      <input className="prop-input" type="number" value={selectedNode.props.style?.fontSize || ''} onChange={e => updateSelectedStyle('fontSize', e.target.value ? parseInt(e.target.value) : '')} placeholder="16"/>
                    </div>
                    <div className="prop-group">
                      <label className="prop-label">Font Family</label>
                      <select className="prop-input" value={selectedNode.props.style?.fontFamily || ''} onChange={e => updateSelectedStyle('fontFamily', e.target.value)}>
                        <option value="">Default</option>
                        <option value="Inter, sans-serif">Inter</option>
                        <option value="Outfit, sans-serif">Outfit</option>
                        <option value="Roboto, sans-serif">Roboto</option>
                        <option value="ui-monospace, monospace">Monospace</option>
                        <option value="serif">Serif</option>
                      </select>
                    </div>
                    <div className="prop-group">
                      <label className="prop-label">Font Weight & Style</label>
                      <div className="button-row">
                        <button
                          className={`prop-toggle ${isBold ? 'active' : ''}`}
                          onClick={() => updateSelectedStyle('fontWeight', isBold ? 'normal' : 'bold')}
                        >
                          <Bold size={14} /> Bold
                        </button>
                        <button
                          className={`prop-toggle ${isItalic ? 'active' : ''}`}
                          onClick={() => updateSelectedStyle('fontStyle', isItalic ? 'normal' : 'italic')}
                        >
                          <Italic size={14} /> Italic
                        </button>
                      </div>
                    </div>
                    <div className="prop-group">
                      <label className="prop-label">Border Radius (px)</label>
                      <input className="prop-input" type="number" value={selectedNode.props.style?.borderRadius || ''} onChange={e => updateSelectedStyle('borderRadius', e.target.value ? parseInt(e.target.value) : '')} placeholder="8"/>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="sidebar-hint" style={{padding: 16}}>Select a component to edit its properties.</div>
            )}
          </aside>
        </div>
      ) : (
        <div className="logic-workspace">
          <div className="logic-sidebar">
            <h3>Logic Sandbox</h3>
            <p>Write your custom JavaScript logic here. Split it across multiple files below to keep things organized.</p>
            <p>Use <code>Sidekick.pressSystemKey("KeyName")</code> to interact with the host OS.</p>
            <p>At export, all files are combined into a single <code>logic.js</code> in tab order — define <code>state()</code> and <code>apply_intent()</code> once, in whichever file makes sense.</p>
          </div>
          <div className="logic-editor-container">
            <div className="logic-tabs">
              {logicFiles.map(f => (
                <div
                  key={f.id}
                  className={`logic-tab ${f.id === activeLogicFileId ? 'active' : ''}`}
                  onClick={() => setActiveLogicFileId(f.id)}
                >
                  <span className="logic-tab-name">{f.name}</span>
                  <button
                    className="logic-tab-icon"
                    onClick={(e) => { e.stopPropagation(); renameLogicFile(f.id); }}
                    title="Rename"
                  >
                    <Pencil size={11} />
                  </button>
                  <button
                    className="logic-tab-icon"
                    onClick={(e) => { e.stopPropagation(); deleteLogicFile(f.id); }}
                    title="Delete"
                    disabled={logicFiles.length <= 1}
                  >
                    <X size={12} />
                  </button>
                </div>
              ))}
              <button className="logic-tab-add" onClick={addLogicFile} title="Add logic file">
                <Plus size={14} />
              </button>
            </div>
            <div className="logic-editor-body">
              <Editor
                height="100%"
                defaultLanguage="javascript"
                theme="vs-dark"
                path={getActiveLogicFile()?.id}
                value={getActiveLogicFile()?.code ?? ''}
                onChange={(val) => updateActiveLogicCode(val || '')}
                options={{
                  minimap: { enabled: false },
                  fontSize: 14,
                  fontFamily: 'JetBrains Mono, monospace',
                  padding: { top: 16 }
                }}
              />
            </div>
          </div>
        </div>
      )}

      {dialog.kind !== 'none' && (
        <div className="dialog-overlay" onClick={closeDialog}>
          <div className="dialog-box" onClick={e => e.stopPropagation()}>
            <h3 className="dialog-title">{dialog.title}</h3>
            {dialog.kind === 'confirm' && <p className="dialog-message">{dialog.message}</p>}
            {dialog.kind === 'prompt' && (
              <>
                {dialog.message && <p className="dialog-message">{dialog.message}</p>}
                <input
                  className="dialog-input"
                  autoFocus
                  value={promptValue}
                  onChange={e => setPromptValue(e.target.value)}
                  onFocus={e => e.target.select()}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { dialog.onConfirm(promptValue); closeDialog(); }
                    if (e.key === 'Escape') closeDialog();
                  }}
                />
              </>
            )}
            <div className="dialog-actions">
              <button className="dialog-btn-cancel" onClick={closeDialog}>Cancel</button>
              <button
                className={`dialog-btn-confirm ${dialog.kind === 'confirm' && dialog.danger ? 'danger' : ''}`}
                onClick={() => {
                  if (dialog.kind === 'confirm') dialog.onConfirm();
                  if (dialog.kind === 'prompt') dialog.onConfirm(promptValue);
                  closeDialog();
                }}
              >
                {dialog.kind === 'confirm' ? (dialog.confirmLabel || 'Confirm') : 'OK'}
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
