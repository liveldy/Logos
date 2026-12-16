import React, { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Search, X } from 'lucide-react';
import { useI18n } from '../i18n';

export interface CustomSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  group?: string;
}

export interface CustomSelectChangeEvent {
  target: { value: string };
  currentTarget: { value: string };
}

export interface CustomSelectProps {
  value?: string | number | null;
  defaultValue?: string | number;
  onChange?: (e: CustomSelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  options?: CustomSelectOption[];
  children?: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  disabled?: boolean;
  placeholder?: string;
  title?: string;
  'aria-label'?: string;
  id?: string;
  required?: boolean;
  searchable?: boolean;
  sheetTitle?: string;
}

function extractNodeText(node: React.ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractNodeText).join('');
  if (React.isValidElement(node)) {
    return extractNodeText((node.props as { children?: React.ReactNode }).children);
  }
  return '';
}

function parseChildrenOptions(
  children: React.ReactNode,
  currentGroup?: string,
  acc: CustomSelectOption[] = [],
): CustomSelectOption[] {
  React.Children.forEach(children, (child) => {
    if (!React.isValidElement(child)) return;
    if (child.type === React.Fragment) {
      parseChildrenOptions((child.props as { children?: React.ReactNode }).children, currentGroup, acc);
      return;
    }
    const props = child.props as {
      value?: string | number;
      label?: string;
      disabled?: boolean;
      children?: React.ReactNode;
    };
    if (typeof child.type === 'string' && child.type.toLowerCase() === 'optgroup') {
      parseChildrenOptions(props.children, props.label || '', acc);
      return;
    }
    if (typeof child.type === 'string' && child.type.toLowerCase() === 'option') {
      const label = extractNodeText(props.children).trim() || String(props.value ?? '');
      const val = props.value !== undefined ? String(props.value) : label;
      acc.push({
        value: val,
        label,
        disabled: Boolean(props.disabled),
        group: currentGroup,
      });
      return;
    }
    if (props.children) {
      parseChildrenOptions(props.children, currentGroup, acc);
    }
  });
  return acc;
}

function detectMobileSelectViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth <= 768 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches && window.innerWidth <= 960);
}

export const CustomSelect: React.FC<CustomSelectProps> = ({
  value,
  defaultValue,
  onChange,
  onValueChange,
  options: propOptions,
  children,
  className = 'select',
  style,
  disabled = false,
  placeholder,
  title,
  'aria-label': ariaLabel,
  id,
  required,
  searchable,
  sheetTitle,
}) => {
  const { tx } = useI18n();
  const effectivePlaceholder = placeholder ?? tx('请选择…', 'Select…');
  const autoId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [open, setOpen] = useState(false);
  const [internalVal, setInternalVal] = useState<string>(() =>
    defaultValue !== undefined ? String(defaultValue) : '',
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isMobile, setIsMobile] = useState<boolean>(() => detectMobileSelectViewport());
  const [popoverRect, setPopoverRect] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxWidth: number;
    maxHeight: number;
    openUpward: boolean;
  }>({
    top: 0,
    left: 0,
    minWidth: 180,
    maxWidth: 420,
    maxHeight: 280,
    openUpward: false,
  });

  const resolvedOptions = useMemo(() => {
    if (propOptions && propOptions.length > 0) return propOptions;
    return parseChildrenOptions(children);
  }, [propOptions, children]);

  const isControlled = value !== undefined;
  const currentVal = isControlled
    ? value === null
      ? ''
      : String(value)
    : internalVal;

  const selectedOption = useMemo(
    () => resolvedOptions.find((o) => o.value === currentVal) || null,
    [resolvedOptions, currentVal],
  );

  const showSearch = searchable ?? resolvedOptions.length >= 12;

  const filteredOptions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return resolvedOptions;
    return resolvedOptions.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q)),
    );
  }, [resolvedOptions, searchQuery]);

  const computePosition = useCallback(() => {
    const mobile = detectMobileSelectViewport();
    setIsMobile(mobile);
    if (mobile || !triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 8;
    const minW = Math.max(rect.width, 168);
    const maxW = Math.min(Math.max(rect.width + 120, 320), vw - margin * 2);
    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUpward = spaceBelow < 180 && spaceAbove > spaceBelow;
    const maxHeight = Math.max(140, Math.min(320, (openUpward ? spaceAbove : spaceBelow) - 6));
    const left = Math.max(margin, Math.min(rect.left, vw - minW - margin));
    const top = openUpward ? Math.max(margin, rect.top - 4) : rect.bottom + 4;
    setPopoverRect({
      top,
      left,
      minWidth: minW,
      maxWidth: maxW,
      maxHeight,
      openUpward,
    });
  }, []);

  const closeMenu = useCallback(() => {
    setOpen(false);
    setSearchQuery('');
    setActiveIndex(-1);
  }, []);

  const commitValue = useCallback(
    (nextVal: string) => {
      if (!isControlled) setInternalVal(nextVal);
      if (onChange) {
        onChange({
          target: { value: nextVal },
          currentTarget: { value: nextVal },
        });
      }
      if (onValueChange) onValueChange(nextVal);
      closeMenu();
    },
    [isControlled, onChange, onValueChange, closeMenu],
  );

  const toggleOpen = () => {
    if (disabled) return;
    if (open) {
      closeMenu();
      return;
    }
    computePosition();
    const idx = resolvedOptions.findIndex((o) => o.value === currentVal && !o.disabled);
    setActiveIndex(idx >= 0 ? idx : resolvedOptions.findIndex((o) => !o.disabled));
    setSearchQuery('');
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    if (!isMobile && showSearch) {
      setTimeout(() => searchInputRef.current?.focus(), 20);
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      closeMenu();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMenu();
        triggerRef.current?.focus();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => {
          for (let step = 1; step <= filteredOptions.length; step++) {
            const cand = (Math.max(-1, prev) + step) % Math.max(1, filteredOptions.length);
            if (filteredOptions[cand] && !filteredOptions[cand].disabled) return cand;
          }
          return prev;
        });
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => {
          const len = filteredOptions.length;
          if (len === 0) return -1;
          for (let step = 1; step <= len; step++) {
            const base = prev < 0 ? 0 : prev;
            const cand = (base - step + len) % len;
            if (filteredOptions[cand] && !filteredOptions[cand].disabled) return cand;
          }
          return prev;
        });
        return;
      }
      if (e.key === 'Enter') {
        const picked = filteredOptions[activeIndex];
        if (picked && !picked.disabled) {
          e.preventDefault();
          commitValue(picked.value);
        }
      }
    };
    const onViewportChange = () => computePosition();
    const onAnyScroll = (e: Event) => {
      if (menuRef.current && e.target instanceof Node && menuRef.current.contains(e.target)) {
        return;
      }
      computePosition();
    };

    document.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('resize', onViewportChange);
    window.addEventListener('scroll', onAnyScroll, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('resize', onViewportChange);
      window.removeEventListener('scroll', onAnyScroll, true);
    };
  }, [open, isMobile, showSearch, filteredOptions, activeIndex, closeMenu, commitValue, computePosition]);

  // Scroll active item into view when menu opens or navigates
  useEffect(() => {
    if (!open || activeIndex < 0 || !menuRef.current) return;
    const el = menuRef.current.querySelector<HTMLElement>(`[data-opt-idx="${activeIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex]);

  const displayLabel = selectedOption
    ? selectedOption.label
    : resolvedOptions.find((o) => o.value === '')?.label || placeholder;

  const isMissingRequired = Boolean(required && !currentVal);

  const groupedRows = useMemo(() => {
    const rows: Array<{ type: 'group'; label: string } | { type: 'option'; opt: CustomSelectOption; flatIdx: number }> = [];
    let lastGroup: string | undefined;
    filteredOptions.forEach((opt, idx) => {
      if (opt.group && opt.group !== lastGroup) {
        lastGroup = opt.group;
        rows.push({ type: 'group', label: opt.group });
      }
      rows.push({ type: 'option', opt, flatIdx: idx });
    });
    return rows;
  }, [filteredOptions]);

  const renderOptionsBody = () => (
    <>
      {showSearch && (
        <div className="custom-select-search">
          <Search size={13} color="var(--text-muted)" />
          <input
            ref={searchInputRef}
            type="text"
            className="custom-select-search-input"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder={tx('搜索选项…', 'Filter options…')}
          />
          {searchQuery && (
            <button
              type="button"
              className="custom-select-clear"
              onClick={() => setSearchQuery('')}
              aria-label={tx('清空筛选', 'Clear filter')}
            >
              <X size={12} />
            </button>
          )}
        </div>
      )}
      <div className="custom-select-list" role="listbox" aria-labelledby={id || autoId}>
        {groupedRows.length === 0 ? (
          <div className="custom-select-empty">{tx('无匹配选项', 'No matching options')}</div>
        ) : (
          groupedRows.map((row, rIdx) => {
            if (row.type === 'group') {
              return (
                <div key={`grp-${rIdx}-${row.label}`} className="custom-select-group">
                  {row.label}
                </div>
              );
            }
            const { opt, flatIdx } = row;
            const isSelected = opt.value === currentVal;
            const isHighlighted = flatIdx === activeIndex;
            return (
              <button
                key={`opt-${flatIdx}-${opt.value}`}
                type="button"
                role="option"
                data-opt-idx={flatIdx}
                aria-selected={isSelected}
                disabled={opt.disabled}
                className={`custom-select-option${isSelected ? ' is-selected' : ''}${isHighlighted ? ' is-highlighted' : ''}`}
                onClick={(e) => {
                  e.stopPropagation();
                  if (!opt.disabled) commitValue(opt.value);
                }}
              >
                <span className="custom-select-option-label">{opt.label}</span>
                {isSelected && <Check size={14} className="custom-select-check" />}
              </button>
            );
          })
        )}
      </div>
    </>
  );

  const menuNode =
    open && typeof document !== 'undefined'
      ? createPortal(
          isMobile ? (
            <div
              className="custom-select-sheet-backdrop"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                closeMenu();
              }}
            >
              <div
                ref={menuRef}
                className="custom-select-sheet"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-label={sheetTitle || ariaLabel || title || tx('选择项', 'Select option')}
              >
                <div className="custom-select-sheet-handle" />
                <div className="custom-select-sheet-head">
                  <span className="custom-select-sheet-title">{sheetTitle || ariaLabel || title || effectivePlaceholder}</span>
                  <button
                    type="button"
                    className="btn btn-xs btn-icon-only"
                    onClick={closeMenu}
                    aria-label={tx('关闭选择框', 'Close picker')}
                  >
                    <X size={14} />
                  </button>
                </div>
                {renderOptionsBody()}
              </div>
            </div>
          ) : (
            <div
              ref={menuRef}
              className={`custom-select-popover${popoverRect.openUpward ? ' is-upward' : ''}`}
              style={{
                top: popoverRect.top,
                left: popoverRect.left,
                minWidth: popoverRect.minWidth,
                maxWidth: popoverRect.maxWidth,
                transform: popoverRect.openUpward ? 'translateY(-100%)' : undefined,
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{ maxHeight: popoverRect.maxHeight, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                {renderOptionsBody()}
              </div>
            </div>
          ),
          document.body,
        )
      : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id || autoId}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel || title || (selectedOption ? selectedOption.label : placeholder)}
        aria-required={required || undefined}
        data-invalid={isMissingRequired ? 'true' : undefined}
        title={title || (selectedOption ? selectedOption.label : undefined)}
        disabled={disabled}
        className={`${className} custom-select-trigger${open ? ' is-open' : ''}${!selectedOption ? ' is-placeholder' : ''}`}
        style={style}
        onClick={(e) => {
          e.stopPropagation();
          toggleOpen();
        }}
      >
        <span className="custom-select-value">{displayLabel}</span>
        <ChevronDown size={14} className={`custom-select-arrow${open ? ' is-open' : ''}`} />
      </button>
      {required && (
        <input
          type="text"
          tabIndex={-1}
          aria-hidden="true"
          required
          value={currentVal}
          onChange={() => {}}
          className="custom-select-required-proxy"
        />
      )}
      {menuNode}
    </>
  );
};
