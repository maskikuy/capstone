import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';

const DarkSelect = ({ value, onChange, options = [], placeholder = 'Pilih pilihan', disabled = false, invalid = false, ariaLabel, style = {}, menuMaxHeight = 300, nowrapOptions = false, menuOffsetLeft = 0, menuWidth }) => {
  const wrapperRef = useRef(null);
  const triggerRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const selectedIndex = options.findIndex(option => String(option.value) === String(value));
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : null;

  useEffect(() => {
    const handleOutsideClick = event => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (open) setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
  }, [open, selectedIndex]);

  const chooseOption = option => {
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const handleKeyDown = event => {
    if (disabled) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
      } else {
        setActiveIndex(index => Math.min(index + 1, options.length - 1));
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        setActiveIndex(selectedIndex >= 0 ? selectedIndex : Math.max(options.length - 1, 0));
      } else {
        setActiveIndex(index => Math.max(index - 1, 0));
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      setActiveIndex(Math.max(options.length - 1, 0));
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (open) chooseOption(options[activeIndex]);
      else setOpen(true);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setOpen(false);
    }
  };

  const triggerStyle = {
    ...style,
    width: '100%',
    minWidth: 0,
    minHeight: style.minHeight || '42px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '10px',
    padding: style.padding || '10px 14px',
    backgroundColor: style.backgroundColor || '#1c1d27',
    color: style.color || '#f1f5f9',
    border: invalid ? '1px solid #ef4444' : style.border !== undefined ? style.border : `1px solid ${open ? '#d8a744' : '#282a36'}`,
    borderRadius: style.borderRadius || '8px',
    fontSize: style.fontSize || '13.5px',
    lineHeight: 1.4,
    textAlign: style.textAlign || 'left',
    cursor: disabled ? 'not-allowed' : 'pointer',
    opacity: disabled ? 0.6 : 1,
    outline: 'none',
    boxSizing: 'border-box'
  };

  return (
    <div ref={wrapperRef} style={{ position: 'relative', width: '100%', minWidth: 0, flex: 1, height: '100%' }}>
      <button
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-label={ariaLabel || placeholder}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={selectedOption ? String(selectedOption.label) : placeholder}
        disabled={disabled}
        onClick={() => setOpen(current => !current)}
        onKeyDown={handleKeyDown}
        style={triggerStyle}
      >
        <span style={{ minWidth: 0, flex: 1, overflow: nowrapOptions ? 'hidden' : 'visible', textOverflow: nowrapOptions ? 'ellipsis' : 'clip', overflowWrap: nowrapOptions ? 'normal' : 'anywhere', whiteSpace: nowrapOptions ? 'nowrap' : 'normal', color: selectedOption ? (style.color || '#f1f5f9') : '#94a3b8' }}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={16} color="#94a3b8" style={{ flexShrink: 0, transform: open ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.15s ease' }} />
      </button>
      {open && (
        <div
          role="listbox"
          aria-label={ariaLabel || placeholder}
          style={{
            position: 'absolute',
            top: 'calc(100% + 6px)',
            left: menuOffsetLeft,
            right: menuWidth ? 'auto' : 0,
            width: menuWidth || 'auto',
            maxWidth: 'calc(100vw - 24px)',
            zIndex: 3000,
            maxHeight: `${menuMaxHeight}px`,
            overflowY: 'auto',
            overflowX: 'hidden',
            padding: '5px',
            backgroundColor: '#1b1d27',
            border: '1px solid #3a3d4c',
            borderRadius: '10px',
            boxShadow: '0 14px 32px rgba(0,0,0,0.48)'
          }}
        >
          {options.length > 0 ? options.map((option, index) => {
            const selected = String(option.value) === String(value);
            const active = index === activeIndex;
            return (
              <button
                key={`${String(option.value)}-${index}`}
                type="button"
                role="option"
                aria-selected={selected}
                disabled={option.disabled}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => chooseOption(option)}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'flex-start',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '8px 10px',
                  boxSizing: 'border-box',
                  border: 'none',
                  borderRadius: '7px',
                  backgroundColor: selected ? 'rgba(216,167,68,0.16)' : active ? '#292c39' : 'transparent',
                  color: option.disabled ? '#64748b' : selected ? '#e5bd65' : '#d5d9e2',
                  fontSize: '13px',
                  lineHeight: 1.4,
                  textAlign: 'left',
                  cursor: option.disabled ? 'not-allowed' : 'pointer',
                  overflowWrap: nowrapOptions ? 'normal' : 'anywhere',
                  whiteSpace: nowrapOptions ? 'nowrap' : 'normal',
                  minHeight: '36px'
                }}
                title={String(option.label)}
              >
                <span style={{ minWidth: 0, flex: 1, overflow: nowrapOptions ? 'hidden' : 'visible', textOverflow: nowrapOptions ? 'ellipsis' : 'clip', overflowWrap: nowrapOptions ? 'normal' : 'anywhere', whiteSpace: nowrapOptions ? 'nowrap' : 'normal' }}>{option.label}</span>
                {selected && <Check size={15} color="#d8a744" style={{ flexShrink: 0, marginTop: '1px' }} />}
              </button>
            );
          }) : (
            <div style={{ padding: '10px', color: '#94a3b8', fontSize: '12px' }}>Tidak ada pilihan</div>
          )}
        </div>
      )}
    </div>
  );
};

export default DarkSelect;
