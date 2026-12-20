import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownAZ,
  ArrowUpAZ,
  Bold,
  Columns,
  Download,
  Italic,
  Minus,
  Plus,
  Redo2,
  Rows,
  Search,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { saveTextToDevice } from '../api';
import { useI18n } from '../i18n';
import {
  colIndexToLetter,
  evaluateSheetCell,
  makeCellAddr,
  parseCSVRows,
  parseSheetDoc,
  serializeSheetDoc,
  SheetAlign,
  SheetCell,
  SheetDocSpec,
  sheetTabToCSV,
} from '../utils/sheetDocModel';
import { useDialog } from './DialogContext';

interface Props {
  title: string;
  content: string;
  onChangeContent: (nextRaw: string) => void;
}

const FILL_SWATCHES = ['', '#f1f5f9', '#eff6ff', '#ecfdf5', '#eef2ff', '#fef2f2'];
const TEXT_SWATCHES = ['', '#0f172a', '#1d4ed8', '#047857', '#4338ca', '#b91c1c'];

export const SheetDocEditor: React.FC<Props> = ({ title, content, onChangeContent }) => {
  const { tx } = useI18n();
  const dialog = useDialog();
  const parsed = useMemo(() => parseSheetDoc(content), [content]);
  const [spec, setSpec] = useState<SheetDocSpec>(parsed.spec);
  const [activeAddr, setActiveAddr] = useState<{ col: number; row: number }>({ col: 0, row: 0 });
  const [editing, setEditing] = useState(false);
  const [draftVal, setDraftVal] = useState('');
  const [filterText, setFilterText] = useState('');
  const [undoStack, setUndoStack] = useState<SheetDocSpec[]>([]);
  const [redoStack, setRedoStack] = useState<SheetDocSpec[]>([]);
  const [clipboardCell, setClipboardCell] = useState<SheetCell | null>(null);
  const lastEmittedRef = useRef<string>(content);
  const csvInputRef = useRef<HTMLInputElement>(null);
  const fxInputRef = useRef<HTMLInputElement>(null);
  const resizingRef = useRef<{ col: number; startX: number; startW: number } | null>(null);

  useEffect(() => {
    if (content === lastEmittedRef.current) return;
    lastEmittedRef.current = content;
    setSpec(parseSheetDoc(content).spec);
  }, [content]);

  const activeTab = useMemo(
    () => spec.tabs.find((t) => t.id === spec.activeTabId) || spec.tabs[0],
    [spec],
  );
  const activeKey = makeCellAddr(activeAddr.col, activeAddr.row);
  const activeCell: SheetCell = activeTab?.cells[activeKey] || { raw: '' };

  useEffect(() => {
    if (!editing) setDraftVal(activeCell.raw || '');
  }, [activeKey, activeCell.raw, editing]);

  const commitSpec = (next: SheetDocSpec, recordUndo = true) => {
    if (recordUndo) {
      setUndoStack((prev) => [...prev.slice(-39), JSON.parse(JSON.stringify(spec))]);
      setRedoStack([]);
    }
    setSpec(next);
    const ser = serializeSheetDoc(next);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const updateTab = (updater: (tab: typeof activeTab) => typeof activeTab, recordUndo = true) => {
    const next: SheetDocSpec = {
      ...spec,
      tabs: spec.tabs.map((t) => (t.id === activeTab.id ? updater(t) : t)),
    };
    commitSpec(next, recordUndo);
  };

  const commitCellValue = (addr: string, raw: string) => {
    const cur = activeTab.cells[addr];
    if ((cur?.raw || '') === raw) return;
    updateTab((tab) => {
      const cells = { ...tab.cells };
      if (raw === '' && !cur?.bold && !cur?.italic && !cur?.align && !cur?.fg && !cur?.bg) {
        delete cells[addr];
      } else {
        cells[addr] = { ...(cur || { raw: '' }), raw };
      }
      return { ...tab, cells };
    });
  };

  const toggleStyle = (patch: Partial<SheetCell>) => {
    updateTab((tab) => {
      const cur = tab.cells[activeKey] || { raw: '' };
      return { ...tab, cells: { ...tab.cells, [activeKey]: { ...cur, ...patch } } };
    });
  };

  const handleUndo = () => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack((s) => s.slice(0, -1));
    setRedoStack((r) => [...r, JSON.parse(JSON.stringify(spec))]);
    setSpec(prev);
    const ser = serializeSheetDoc(prev);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const handleRedo = () => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack((r) => r.slice(0, -1));
    setUndoStack((s) => [...s, JSON.parse(JSON.stringify(spec))]);
    setSpec(next);
    const ser = serializeSheetDoc(next);
    lastEmittedRef.current = ser;
    onChangeContent(ser);
  };

  const addRow = () => updateTab((t) => ({ ...t, rows: Math.min(500, t.rows + 1) }));
  const delRow = () =>
    updateTab((t) => {
      if (t.rows <= 2) return t;
      const targetRow = t.rows - 1;
      const cells = { ...t.cells };
      for (let c = 0; c < t.cols; c += 1) delete cells[makeCellAddr(c, targetRow)];
      return { ...t, rows: t.rows - 1, cells };
    });
  const addCol = () => updateTab((t) => ({ ...t, cols: Math.min(40, t.cols + 1) }));
  const delCol = () =>
    updateTab((t) => {
      if (t.cols <= 2) return t;
      const targetCol = t.cols - 1;
      const cells = { ...t.cells };
      for (let r = 0; r < t.rows; r += 1) delete cells[makeCellAddr(targetCol, r)];
      return { ...t, cols: t.cols - 1, cells };
    });

  const sortActiveColumn = (asc: boolean) => {
    updateTab((tab) => {
      const dataRows: Array<Array<SheetCell | undefined>> = [];
      let lastNonEmpty = 0;
      for (let r = 1; r < tab.rows; r += 1) {
        const rowArr: Array<SheetCell | undefined> = [];
        let hasAny = false;
        for (let c = 0; c < tab.cols; c += 1) {
          const cell = tab.cells[makeCellAddr(c, r)];
          if (cell?.raw) hasAny = true;
          rowArr.push(cell ? { ...cell } : undefined);
        }
        if (hasAny) {
          lastNonEmpty = r;
          dataRows.push(rowArr);
        }
      }
      if (dataRows.length === 0) return tab;
      dataRows.sort((a, b) => {
        const va = (a[activeAddr.col]?.raw || '').trim();
        const vb = (b[activeAddr.col]?.raw || '').trim();
        const na = Number(va.replace(/,/g, ''));
        const nb = Number(vb.replace(/,/g, ''));
        const cmp = va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)
          ? na - nb
          : va.localeCompare(vb, 'zh-CN');
        return asc ? cmp : -cmp;
      });
      const nextCells: Record<string, SheetCell> = {};
      for (let c = 0; c < tab.cols; c += 1) {
        const hdr = tab.cells[makeCellAddr(c, 0)];
        if (hdr) nextCells[makeCellAddr(c, 0)] = { ...hdr };
      }
      dataRows.forEach((rowArr, idx) => {
        const r = idx + 1;
        for (let c = 0; c < tab.cols; c += 1) {
          if (rowArr[c]) nextCells[makeCellAddr(c, r)] = rowArr[c]!;
        }
      });
      for (let r = Math.max(lastNonEmpty + 1, dataRows.length + 1); r < tab.rows; r += 1) {
        for (let c = 0; c < tab.cols; c += 1) {
          const rest = tab.cells[makeCellAddr(c, r)];
          if (rest && !rest.raw) nextCells[makeCellAddr(c, r)] = { ...rest };
        }
      }
      return { ...tab, cells: nextCells };
    });
  };

  const handleExportCSV = async () => {
    const csv = sheetTabToCSV(activeTab);
    const filename = `${(title || spec.title || 'sheet').replace(/[<>:"/\\|?*]+/g, '_')}_${activeTab.name}.csv`;
    const res = await saveTextToDevice(filename, '\uFEFF' + csv, 'text/csv;charset=utf-8');
    if (res && !res.cancelled) {
      dialog.toast(tx(`已导出 CSV：${filename}`, `Exported CSV: ${filename}`), 'success');
    }
  };

  const handleImportCSV = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCSVRows(String(reader.result || ''));
      if (rows.length === 0) return;
      updateTab((tab) => {
        const cells: Record<string, SheetCell> = {};
        let maxC = tab.cols;
        rows.forEach((row, r) => {
          maxC = Math.max(maxC, row.length);
          row.forEach((val, c) => {
            if (val !== '') {
              cells[makeCellAddr(c, r)] = { raw: val, bold: r === 0, bg: r === 0 ? '#f1f5f9' : undefined };
            }
          });
        });
        return { ...tab, cols: Math.min(40, maxC), rows: Math.min(500, Math.max(tab.rows, rows.length + 2)), cells };
      });
      dialog.toast(tx('已导入 CSV 数据', 'Imported CSV data'), 'success');
    };
    reader.readAsText(file);
  };

  const startResizeCol = (col: number, e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const startW = activeTab.colWidths[col] || 110;
    resizingRef.current = { col, startX: e.clientX, startW };
    const onMove = (me: MouseEvent) => {
      const st = resizingRef.current;
      if (!st) return;
      const w = Math.max(56, Math.min(480, st.startW + (me.clientX - st.startX)));
      setSpec((prev) => ({
        ...prev,
        tabs: prev.tabs.map((t) =>
          t.id === activeTab.id ? { ...t, colWidths: { ...t.colWidths, [st.col]: w } } : t,
        ),
      }));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (resizingRef.current) {
        resizingRef.current = null;
        setSpec((latest) => {
          const ser = serializeSheetDoc(latest);
          lastEmittedRef.current = ser;
          onChangeContent(ser);
          return latest;
        });
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleGridKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      handleRedo();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
      setClipboardCell({ ...activeCell });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && clipboardCell) {
      e.preventDefault();
      updateTab((t) => ({ ...t, cells: { ...t.cells, [activeKey]: { ...clipboardCell } } }));
      return;
    }
    if (e.key === 'ArrowRight' || e.key === 'Tab') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: Math.min(activeTab.cols - 1, a.col + 1), row: a.row }));
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: Math.max(0, a.col - 1), row: a.row }));
    } else if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: a.col, row: Math.min(activeTab.rows - 1, a.row + 1) }));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveAddr((a) => ({ col: a.col, row: Math.max(0, a.row - 1) }));
    } else if (e.key === 'F2') {
      e.preventDefault();
      setDraftVal(activeCell.raw || '');
      setEditing(true);
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      commitCellValue(activeKey, '');
    } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      setDraftVal(e.key);
      setEditing(true);
    }
  };

  const fNorm = filterText.trim().toLowerCase();

  return (
    <div className="sheet-editor-root" tabIndex={0} onKeyDown={handleGridKeyDown}>
      <div className="sheet-toolbar">
        <div className="sheet-tb-group">
          <button type="button" className="btn btn-sm btn-icon-only" title={tx('撤销', 'Undo')} disabled={undoStack.length === 0} onClick={handleUndo}>
            <Undo2 size={13} />
          </button>
          <button type="button" className="btn btn-sm btn-icon-only" title={tx('重做', 'Redo')} disabled={redoStack.length === 0} onClick={handleRedo}>
            <Redo2 size={13} />
          </button>
          <span className="sheet-tb-sep" />
          <button
            type="button"
            className={`btn btn-sm btn-icon-only ${activeCell.bold ? 'btn-primary' : ''}`}
            title={tx('加粗', 'Bold')}
            onClick={() => toggleStyle({ bold: !activeCell.bold })}
          >
            <Bold size={13} />
          </button>
          <button
            type="button"
            className={`btn btn-sm btn-icon-only ${activeCell.italic ? 'btn-primary' : ''}`}
            title={tx('斜体', 'Italic')}
            onClick={() => toggleStyle({ italic: !activeCell.italic })}
          >
            <Italic size={13} />
          </button>
          {(['left', 'center', 'right'] as SheetAlign[]).map((al) => (
            <button
              key={al}
              type="button"
              className={`btn btn-sm btn-icon-only ${(activeCell.align || 'left') === al ? 'btn-primary' : ''}`}
              title={al}
              onClick={() => toggleStyle({ align: al })}
            >
              {al === 'left' ? <AlignLeft size={13} /> : al === 'center' ? <AlignCenter size={13} /> : <AlignRight size={13} />}
            </button>
          ))}
          <span className="sheet-tb-sep" />
          <div className="sheet-swatch-row" title={tx('文字色', 'Text Color')}>
            {TEXT_SWATCHES.map((c) => (
              <button
                key={`fg-${c || 'none'}`}
                type="button"
                className={`sheet-swatch ${(activeCell.fg || '') === c ? 'is-active' : ''}`}
                style={{ background: c || 'transparent' }}
                onClick={() => toggleStyle({ fg: c || undefined })}
              />
            ))}
          </div>
          <span className="sheet-tb-sep" />
          <div className="sheet-swatch-row" title={tx('填充色', 'Fill Color')}>
            {FILL_SWATCHES.map((c) => (
              <button
                key={`bg-${c || 'none'}`}
                type="button"
                className={`sheet-swatch ${(activeCell.bg || '') === c ? 'is-active' : ''}`}
                style={{ background: c || 'var(--bg)' }}
                onClick={() => toggleStyle({ bg: c || undefined })}
              />
            ))}
          </div>
        </div>

        <div className="sheet-tb-group">
          <button type="button" className="btn btn-sm" title={tx('升序排序当前列', 'Sort Asc')} onClick={() => sortActiveColumn(true)}>
            <ArrowUpAZ size={13} />
          </button>
          <button type="button" className="btn btn-sm" title={tx('降序排序当前列', 'Sort Desc')} onClick={() => sortActiveColumn(false)}>
            <ArrowDownAZ size={13} />
          </button>
          <span className="sheet-tb-sep" />
          <button type="button" className="btn btn-sm" onClick={addRow}><Rows size={12} /><Plus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={delRow}><Rows size={12} /><Minus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={addCol}><Columns size={12} /><Plus size={11} /></button>
          <button type="button" className="btn btn-sm" onClick={delCol}><Columns size={12} /><Minus size={11} /></button>
          <span className="sheet-tb-sep" />
          <div className="sheet-filter-box">
            <Search size={12} />
            <input
              placeholder={tx('筛选…', 'Filter…')}
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
            />
          </div>
          <button type="button" className="btn btn-sm" title={tx('导入 CSV', 'Import CSV')} onClick={() => csvInputRef.current?.click()}>
            <Upload size={13} />
          </button>
          <button type="button" className="btn btn-sm" title={tx('导出 CSV', 'Export CSV')} onClick={() => void handleExportCSV()}>
            <Download size={13} />
          </button>
          <input ref={csvInputRef} type="file" accept=".csv,text/csv" style={{ display: 'none' }} onChange={handleImportCSV} />
        </div>
      </div>

      <div className="sheet-fx-bar">
        <span className="sheet-fx-addr mono">{activeKey}</span>
        <span className="sheet-fx-label">fx</span>
        <input
          ref={fxInputRef}
          className="sheet-fx-input mono"
          value={editing ? draftVal : activeCell.raw || ''}
          placeholder={tx('输入文本或公式，如 =SUM(B2:B4)', 'Enter text or formula, e.g. =SUM(B2:B4)')}
          onFocus={() => {
            if (!editing) {
              setDraftVal(activeCell.raw || '');
              setEditing(true);
            }
          }}
          onChange={(e) => setDraftVal(e.target.value)}
          onBlur={() => {
            if (editing) {
              commitCellValue(activeKey, draftVal);
              setEditing(false);
            }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commitCellValue(activeKey, draftVal);
              setEditing(false);
              setActiveAddr((a) => ({ col: a.col, row: Math.min(activeTab.rows - 1, a.row + 1) }));
            } else if (e.key === 'Escape') {
              setEditing(false);
              setDraftVal(activeCell.raw || '');
            }
            e.stopPropagation();
          }}
        />
      </div>

      <div className="sheet-grid-scroll">
        <table className="sheet-grid-table">
          <thead>
            <tr>
              <th className="sheet-corner" />
              {Array.from({ length: activeTab.cols }, (_, c) => {
                const w = activeTab.colWidths[c] || 110;
                return (
                  <th
                    key={`h-${c}`}
                    className={`sheet-col-head ${activeAddr.col === c ? 'is-active' : ''}`}
                    style={{ width: w, minWidth: w }}
                  >
                    {colIndexToLetter(c)}
                    <span className="sheet-col-resizer" onMouseDown={(e) => startResizeCol(c, e)} />
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: activeTab.rows }, (_, r) => {
              if (fNorm && r > 0) {
                let rowMatches = false;
                for (let c = 0; c < activeTab.cols; c += 1) {
                  const ev = evaluateSheetCell(activeTab, makeCellAddr(c, r)).toLowerCase();
                  if (ev.includes(fNorm)) {
                    rowMatches = true;
                    break;
                  }
                }
                if (!rowMatches) return null;
              }
              return (
                <tr key={`r-${r}`}>
                  <th className={`sheet-row-head ${activeAddr.row === r ? 'is-active' : ''}`}>{r + 1}</th>
                  {Array.from({ length: activeTab.cols }, (_, c) => {
                    const addr = makeCellAddr(c, r);
                    const cell = activeTab.cells[addr];
                    const isSelected = activeAddr.col === c && activeAddr.row === r;
                    const display = evaluateSheetCell(activeTab, addr);
                    return (
                      <td
                        key={addr}
                        className={`sheet-cell ${isSelected ? 'is-selected' : ''}`}
                        style={{
                          fontWeight: cell?.bold ? 700 : 400,
                          fontStyle: cell?.italic ? 'italic' : 'normal',
                          textAlign: cell?.align || 'left',
                          color: cell?.fg || undefined,
                          background: cell?.bg || undefined,
                        }}
                        onClick={() => {
                          if (editing && activeKey !== addr) {
                            commitCellValue(activeKey, draftVal);
                            setEditing(false);
                          }
                          setActiveAddr({ col: c, row: r });
                        }}
                        onDoubleClick={() => {
                          setActiveAddr({ col: c, row: r });
                          setDraftVal(cell?.raw || '');
                          setEditing(true);
                          requestAnimationFrame(() => fxInputRef.current?.focus());
                        }}
                      >
                        {isSelected && editing ? (
                          <input
                            className="sheet-cell-inline-input"
                            autoFocus
                            value={draftVal}
                            onChange={(e) => setDraftVal(e.target.value)}
                            onBlur={() => {
                              commitCellValue(addr, draftVal);
                              setEditing(false);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                commitCellValue(addr, draftVal);
                                setEditing(false);
                                setActiveAddr({ col: c, row: Math.min(activeTab.rows - 1, r + 1) });
                              } else if (e.key === 'Tab') {
                                e.preventDefault();
                                commitCellValue(addr, draftVal);
                                setEditing(false);
                                setActiveAddr({ col: Math.min(activeTab.cols - 1, c + 1), row: r });
                              } else if (e.key === 'Escape') {
                                setEditing(false);
                                setDraftVal(cell?.raw || '');
                              }
                              e.stopPropagation();
                            }}
                          />
                        ) : (
                          <span>{display}</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="sheet-tabs-bar">
        {spec.tabs.map((tab) => (
          <div key={tab.id} className={`sheet-tab-btn ${tab.id === activeTab.id ? 'is-active' : ''}`}>
            <button
              type="button"
              onClick={() => commitSpec({ ...spec, activeTabId: tab.id }, false)}
              onDoubleClick={async () => {
                const nextName = await dialog.prompt({
                  title: tx('重命名工作表', 'Rename Sheet'),
                  defaultValue: tab.name,
                });
                if (nextName && nextName.trim()) {
                  commitSpec({
                    ...spec,
                    tabs: spec.tabs.map((t) => (t.id === tab.id ? { ...t, name: nextName.trim() } : t)),
                  });
                }
              }}
            >
              {tab.name}
            </button>
            {spec.tabs.length > 1 && (
              <button
                type="button"
                className="sheet-tab-del"
                title={tx('删除工作表', 'Delete Sheet')}
                onClick={() => {
                  const rest = spec.tabs.filter((t) => t.id !== tab.id);
                  commitSpec({
                    ...spec,
                    activeTabId: tab.id === activeTab.id ? rest[0].id : spec.activeTabId,
                    tabs: rest,
                  });
                }}
              >
                <Trash2 size={10} />
              </button>
            )}
          </div>
        ))}
        <button
          type="button"
          className="sheet-tab-add"
          title={tx('新增工作表', 'Add Sheet')}
          onClick={() => {
            const newId = `s_${Date.now().toString(36)}`;
            commitSpec({
              ...spec,
              activeTabId: newId,
              tabs: [
                ...spec.tabs,
                { id: newId, name: tx(`工作表${spec.tabs.length + 1}`, `Sheet${spec.tabs.length + 1}`), cols: 6, rows: 14, colWidths: {}, cells: {} },
              ],
            });
          }}
        >
          <Plus size={12} />
        </button>
      </div>
    </div>
  );
};
