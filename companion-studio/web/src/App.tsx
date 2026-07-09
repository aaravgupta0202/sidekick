import React, { useState } from 'react';
import { MousePointer2, GripHorizontal, Type, Heading, Square, ToggleLeft, Download, Plus, LayoutGrid, Smartphone, SlidersHorizontal, PanelLeftDashed, CheckCircle2, Trash2, ChevronUp, ChevronDown, Code, PenTool, FolderOpen, Save, FilePlus, Package } from 'lucide-react';
import Editor from '@monaco-editor/react';
import JSZip from 'jszip';
import './App.css';

type ComponentType = 'Card' | 'Label' | 'Button' | 'Slider' | 'Grid' | 'Toggle';
type AppMode = 'designer' | 'logic';

interface Node {
  id: string;
  type: ComponentType;
  props: Record<string, any>;
  children?: Node[];
}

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

export default function App() {
  const [mode, setMode] = useState<AppMode>('designer');
  const [logicCode, setLogicCode] = useState(defaultLogicJs);
  const [layout, setLayout] = useState<Node>({
    id: 'root',
    type: 'Card',
    props: { title: 'My Custom Companion' },
    children: []
  });
  
  const [selectedId, setSelectedId] = useState<string | null>('root');

  // Project Management State
  const [fileHandle, setFileHandle] = useState<any>(null);
  const [fileName, setFileName] = useState<string>('Untitled');

  const addComponent = (type: ComponentType) => {
    const newNode: Node = {
      id: `node_${Math.random().toString(36).substr(2, 6)}`,
      type,
      props: type === 'Label' ? { text: 'New Label', style: {} } 
           : type === 'Button' ? { label: 'Action', style: {} }
           : type === 'Slider' ? { bind: 'state.value', style: {} }
           : type === 'Grid' ? { columns: 3, style: {} }
           : type === 'Toggle' ? { label: 'Enable', style: {} }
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

  // --- PROJECT MANAGEMENT (File System Access API) ---

  const newProject = () => {
    if (confirm('Create new project? Any unsaved changes will be lost.')) {
      setLayout({ id: 'root', type: 'Card', props: { title: 'Untitled' }, children: [] });
      setLogicCode(defaultLogicJs);
      setSelectedId('root');
      setFileHandle(null);
      setFileName('Untitled');
    }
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
      
      if (project.layout && project.logicCode) {
        setLayout(project.layout);
        setLogicCode(project.logicCode);
        setFileHandle(handle);
        setFileName(file.name.replace('.skproj', ''));
        setSelectedId('root');
      } else {
        alert('Invalid project file.');
      }
    } catch (e) {
      console.log('Open cancelled or failed', e);
    }
  };

  const saveProjectAs = async () => {
    try {
      // @ts-ignore
      const handle = await window.showSaveFilePicker({
        suggestedName: `\${fileName}.skproj`,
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
      const content = JSON.stringify({ layout, logicCode }, null, 2);
      await writable.write(content);
      await writable.close();
      alert('Project saved!');
    } catch (e) {
      alert('Failed to save project.');
      console.error(e);
    }
  };

  const exportElement = async () => {
    const selected = getSelectedNode();
    if (!selected || selected.id === 'root') {
      alert('Select an element (not the root Card) to save as a custom element.');
      return;
    }

    try {
      // @ts-ignore
      const handle = await window.showSaveFilePicker({
        suggestedName: `\${selected.type}_Element.skelem`,
        types: [{ description: 'Sidekick Element', accept: { 'application/json': ['.skelem'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(JSON.stringify(selected, null, 2));
      await writable.close();
      alert('Element saved successfully!');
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
        node.id = `node_\${Math.random().toString(36).substr(2, 6)}`;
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
    
    const zip = new JSZip();
    zip.file('layout.json', layoutJson);
    zip.file('logic.js', logicCode);
    zip.file('manifest.json', JSON.stringify({
      id: "com.custom." + Math.random().toString(36).substr(2, 6),
      name: layout.props.title || "Custom Companion",
      version: "1.0.0",
      triggers: [{ type: "manual" }]
    }, null, 2));
    zip.file('capabilities.json', JSON.stringify([], null, 2));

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
      fontSize: style.fontSize ? `\${style.fontSize}px` : undefined,
      borderRadius: style.borderRadius ? `\${style.borderRadius}px` : undefined,
      padding: style.padding ? `\${style.padding}px` : undefined,
      opacity: style.opacity
    };
    
    if (node.type === 'Label') {
      return (
        <div 
          key={node.id} 
          className={`canvas-item canvas-label \${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          {node.props.text || `{\${node.props.bind}}` || 'Label'}
        </div>
      );
    }
    
    if (node.type === 'Button') {
      return (
        <div 
          key={node.id} 
          className={`canvas-item canvas-button \${isSelected ? 'selected' : ''}`}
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
          className={`canvas-item canvas-slider \${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={{ ...cssStyle, padding: '16px' }}
        >
          <div className="slider-track" style={{ backgroundColor: style.color ? `\${style.color}40` : undefined }}><div className="slider-fill" style={{ backgroundColor: style.color }}></div></div>
        </div>
      );
    }
    
    if (node.type === 'Grid') {
      return (
        <div 
          key={node.id} 
          className={`canvas-item canvas-grid \${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={{ gridTemplateColumns: `repeat(\${node.props.columns || 3}, 1fr)`, ...cssStyle }}
        >
          {node.children?.length === 0 && <div className="grid-empty-state">Select Grid and add items</div>}
          {node.children?.map(renderCanvasNode)}
        </div>
      );
    }

    if (node.type === 'Toggle') {
      return (
        <div 
          key={node.id} 
          className={`canvas-item canvas-toggle \${isSelected ? 'selected' : ''}`}
          onClick={(e) => { e.stopPropagation(); setSelectedId(node.id); }}
          style={cssStyle}
        >
          <span>{node.props.label || 'Toggle'}</span>
          <div className="toggle-switch" style={{ backgroundColor: style.color }}></div>
        </div>
      );
    }

    return null;
  };

  return (
    <div className="studio-layout">
      <header className="studio-header">
        <div className="logo-area">
          <PanelLeftDashed className="logo-icon" />
          <h1>Companion Studio <span>PRO</span></h1>
        </div>

        <div className="file-menu">
          <button className="file-btn" onClick={newProject} title="New Project"><FilePlus size={16} /> New</button>
          <button className="file-btn" onClick={openProject} title="Open Project"><FolderOpen size={16} /> Open</button>
          <button className="file-btn" onClick={saveProject} title="Save Project (Ctrl+S)"><Save size={16} /> Save</button>
          <span className="file-name">{fileName}.skproj</span>
        </div>
        
        <div className="mode-switcher">
          <button className={`mode-btn \${mode === 'designer' ? 'active' : ''}`} onClick={() => setMode('designer')}>
            <PenTool size={16} /> Designer
          </button>
          <button className={`mode-btn \${mode === 'logic' ? 'active' : ''}`} onClick={() => setMode('logic')}>
            <Code size={16} /> Logic (logic.js)
          </button>
        </div>

        <div className="header-actions">
          <button className="btn-primary" onClick={generateExport}>
            <Package size={16} /> Export Package (.zip)
          </button>
        </div>
      </header>
      
      {mode === 'designer' ? (
        <div className="studio-workspace">
          {/* LEFT SIDEBAR: COMPONENTS */}
          <aside className="sidebar components-panel">
            <h3>Components</h3>
            <div className="component-list">
              <button className="comp-btn" onClick={() => addComponent('Label')}>
                <Type size={18} /> Label
              </button>
              <button className="comp-btn" onClick={() => addComponent('Button')}>
                <Square size={18} /> Button
              </button>
              <button className="comp-btn" onClick={() => addComponent('Slider')}>
                <SlidersHorizontal size={18} /> Slider
              </button>
              <button className="comp-btn" onClick={() => addComponent('Toggle')}>
                <ToggleLeft size={18} /> Toggle
              </button>
              <button className="comp-btn" onClick={() => addComponent('Grid')}>
                <LayoutGrid size={18} /> Grid Layout
              </button>
              
              <div className="sidebar-divider"></div>
              
              <button className="comp-btn import-btn" onClick={importElement}>
                <FolderOpen size={18} /> Import Element (.skelem)
              </button>
            </div>
            <div className="sidebar-hint">
              Click to add components. Select a Grid first to add components inside it.
            </div>
          </aside>

          {/* MIDDLE: CANVAS */}
          <main className="canvas-area">
            <div className="phone-frame">
              <div className="notch"></div>
              <div 
                className={`phone-screen \${selectedId === 'root' ? 'root-selected' : ''}`}
                onClick={() => setSelectedId('root')}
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
                      <button onClick={() => moveSelected('up')} title="Move Up"><ChevronUp size={16}/></button>
                      <button onClick={() => moveSelected('down')} title="Move Down"><ChevronDown size={16}/></button>
                      <button onClick={deleteSelected} title="Delete" className="delete-btn"><Trash2 size={16}/></button>
                    </div>
                  )}
                </div>
                
                {/* Core Properties */}
                <div className="props-section">
                  <h4>Core</h4>
                  {selectedNode.type === 'Card' && (
                    <div className="input-group">
                      <label>Card Title</label>
                      <input type="text" value={selectedNode.props.title || ''} onChange={e => updateSelectedProps('title', e.target.value)} />
                    </div>
                  )}
                  
                  {(selectedNode.type === 'Label' || selectedNode.type === 'Button' || selectedNode.type === 'Toggle') && (
                    <div className="input-group">
                      <label>{selectedNode.type === 'Label' ? 'Text (Literal)' : 'Label'}</label>
                      <input type="text" value={selectedNode.props.text || selectedNode.props.label || ''} onChange={e => updateSelectedProps(selectedNode.type === 'Label' ? 'text' : 'label', e.target.value)} placeholder="Enter text..."/>
                    </div>
                  )}
                  
                  {(selectedNode.type === 'Label' || selectedNode.type === 'Slider' || selectedNode.type === 'Toggle') && (
                    <div className="input-group">
                      <label>Bind to State Variable</label>
                      <input type="text" value={selectedNode.props.bind || ''} onChange={e => updateSelectedProps('bind', e.target.value)} placeholder="e.g. state.trackName"/>
                    </div>
                  )}

                  {(selectedNode.type === 'Button' || selectedNode.type === 'Slider' || selectedNode.type === 'Toggle') && (
                    <div className="input-group">
                      <label>Intent ID (On Interaction)</label>
                      <input type="text" value={selectedNode.type === 'Button' ? selectedNode.props.onPress?.intent || '' : selectedNode.props.onChange?.intent || ''} onChange={e => {
                          const propName = selectedNode.type === 'Button' ? 'onPress' : 'onChange';
                          updateSelectedProps(propName, { intent: e.target.value });
                        }} placeholder="e.g. media.playPause"/>
                    </div>
                  )}

                  {selectedNode.type === 'Grid' && (
                    <div className="input-group">
                      <label>Number of Columns</label>
                      <input type="number" min="1" max="6" value={selectedNode.props.columns || 3} onChange={e => updateSelectedProps('columns', parseInt(e.target.value))} />
                    </div>
                  )}
                </div>

                {/* Appearance Properties */}
                {selectedId !== 'root' && (
                  <div className="props-section">
                    <h4>Appearance</h4>
                    <div className="input-group">
                      <label>Text / Primary Color</label>
                      <input type="text" value={selectedNode.props.style?.color || ''} onChange={e => updateSelectedStyle('color', e.target.value)} placeholder="#FFFFFF or rgb(...)"/>
                    </div>
                    <div className="input-group">
                      <label>Background Color</label>
                      <input type="text" value={selectedNode.props.style?.backgroundColor || ''} onChange={e => updateSelectedStyle('backgroundColor', e.target.value)} placeholder="#2A2A2A"/>
                    </div>
                    <div className="input-group">
                      <label>Font Size (px)</label>
                      <input type="number" value={selectedNode.props.style?.fontSize || ''} onChange={e => updateSelectedStyle('fontSize', e.target.value ? parseInt(e.target.value) : '')} placeholder="16"/>
                    </div>
                    <div className="input-group">
                      <label>Border Radius (px)</label>
                      <input type="number" value={selectedNode.props.style?.borderRadius || ''} onChange={e => updateSelectedStyle('borderRadius', e.target.value ? parseInt(e.target.value) : '')} placeholder="8"/>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="empty-props">Select an element on the canvas to edit its properties.</div>
            )}
          </aside>
        </div>
      ) : (
        <div className="logic-workspace">
          <div className="logic-sidebar">
            <h3>Logic Sandbox</h3>
            <p>Write your custom JavaScript logic here.</p>
            <p>Use <code>Sidekick.pressSystemKey("KeyName")</code> to interact with the host OS.</p>
            <p>Exporting will package this script along with your UI into a ready-to-deploy zip.</p>
          </div>
          <div className="logic-editor-container">
            <Editor
              height="100%"
              defaultLanguage="javascript"
              theme="vs-dark"
              value={logicCode}
              onChange={(val) => setLogicCode(val || '')}
              options={{
                minimap: { enabled: false },
                fontSize: 14,
                fontFamily: 'JetBrains Mono, monospace',
                padding: { top: 16 }
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}
