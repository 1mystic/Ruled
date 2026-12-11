/**
 * Ruled dropdown (`src/ui/select.js`).
 *
 * Replaces the browser popup of every `select.rd-select` with a themed listbox.
 * The native <select> stays in the DOM as the source of truth, so code that reads
 * or writes `.value`, edits its options or listens for `change` keeps working.
 *
 * The list is a popover, so it renders in the top layer: no panel, tab bar or
 * dialog can cover or clip it.
 *
 * Also wires `.rd-filefield` labels (the matching style for file inputs).
 */

const GAP = 6;
const EDGE = 8;
let openDropdown = null;

function enhance(select) {
    if (select.dataset.enhanced) return;
    select.dataset.enhanced = 'true';

    const wrap = document.createElement('div');
    wrap.className = 'rd-dd';
    select.before(wrap);

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'rd-select rd-dd-btn';
    button.setAttribute('role', 'combobox');
    button.setAttribute('aria-haspopup', 'listbox');
    button.setAttribute('aria-expanded', 'false');
    const text = document.createElement('span');
    text.className = 'truncate';
    button.append(text);

    const list = document.createElement('div');
    list.className = 'rd-dd-list';
    list.id = `${select.id}-listbox`;
    list.setAttribute('role', 'listbox');
    list.setAttribute('popover', 'manual');
    button.setAttribute('aria-controls', list.id);

    const label = document.querySelector(`label[for="${CSS.escape(select.id)}"]`);
    const name = label ? label.textContent.trim() : select.getAttribute('aria-label') || '';
    if (name) {
        button.setAttribute('aria-label', name);
        list.setAttribute('aria-label', name);
    }
    label?.addEventListener('click', (e) => {
        e.preventDefault();
        button.focus();
    });

    wrap.append(select, button, list);
    select.classList.add('sr-only');
    select.tabIndex = -1;
    select.setAttribute('aria-hidden', 'true');

    let active = -1;
    let typed = '';
    let typedTimer = null;

    const options = () => Array.from(select.options);
    const isOpen = () => openDropdown === api;

    function sync() {
        text.textContent = select.options[select.selectedIndex]?.textContent || '';
        button.disabled = select.disabled;
        if (isOpen()) render();
    }

    function render() {
        list.replaceChildren(...options().map((option, i) => {
            const item = document.createElement('div');
            item.className = 'rd-menu-item rd-dd-option';
            item.id = `${list.id}-${i}`;
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', String(i === select.selectedIndex));
            if (option.disabled) item.setAttribute('aria-disabled', 'true');
            item.textContent = option.textContent;
            item.addEventListener('click', () => choose(i));
            item.addEventListener('pointermove', () => highlight(i, false));
            return item;
        }));
        highlight(active < 0 ? select.selectedIndex : active, false);
    }

    function highlight(i, scroll = true) {
        const items = list.children;
        if (!items.length) return;
        active = Math.max(0, Math.min(items.length - 1, i));
        Array.from(items).forEach((el, n) => el.classList.toggle('is-active', n === active));
        button.setAttribute('aria-activedescendant', items[active].id);
        if (scroll) items[active].scrollIntoView({ block: 'nearest' });
    }

    /** Places the list under the button, or above it when there is more room there. */
    function place() {
        const rect = button.getBoundingClientRect();
        const vw = document.documentElement.clientWidth;
        const vh = window.visualViewport?.height || window.innerHeight;
        if (rect.bottom < 0 || rect.top > vh || !rect.width) return close();

        const width = Math.min(Math.max(rect.width, 220), vw - EDGE * 2);
        list.style.width = `${width}px`;
        list.style.left = `${Math.max(EDGE, Math.min(rect.left, vw - width - EDGE))}px`;
        list.style.maxHeight = 'none';
        const wanted = Math.min(list.scrollHeight + 2, 320);
        const below = vh - rect.bottom - GAP - EDGE;
        const above = rect.top - GAP - EDGE;
        const up = below < wanted && above > below;
        const height = Math.min(wanted, up ? above : below);
        list.style.maxHeight = `${height}px`;
        list.style.top = `${up ? rect.top - GAP - height : rect.bottom + GAP}px`;
    }

    function open() {
        if (isOpen() || button.disabled) return;
        openDropdown?.close();
        openDropdown = api;
        active = select.selectedIndex;
        list.showPopover?.();
        list.classList.add('is-open');
        button.setAttribute('aria-expanded', 'true');
        button.focus({ preventScroll: true });
        render();
        place();
        highlight(active);
    }

    function close() {
        if (!isOpen()) return;
        openDropdown = null;
        if (list.matches('[popover]') && list.hidePopover) list.hidePopover();
        list.classList.remove('is-open');
        button.setAttribute('aria-expanded', 'false');
        button.removeAttribute('aria-activedescendant');
    }

    function choose(i) {
        const option = select.options[i];
        if (!option || option.disabled) return;
        close();
        if (i === select.selectedIndex) return;
        select.selectedIndex = i;
        sync();
        select.dispatchEvent(new Event('input', { bubbles: true }));
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function typeahead(char) {
        clearTimeout(typedTimer);
        typed += char.toLowerCase();
        typedTimer = setTimeout(() => { typed = ''; }, 600);
        const i = options().findIndex((o) => o.textContent.trim().toLowerCase().startsWith(typed));
        if (i >= 0) highlight(i);
    }

    button.addEventListener('click', () => (isOpen() ? close() : open()));
    button.addEventListener('blur', close);
    // Keep focus on the button while the list is clicked or scrolled with a mouse.
    list.addEventListener('mousedown', (e) => e.preventDefault());

    button.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || e.key === 'Tab') return;
        const printable = e.key.length === 1 && e.key !== ' ';
        if (!isOpen()) {
            if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(e.key)) {
                e.preventDefault();
                e.stopPropagation();
                open();
            }
            return;
        }
        // While open, keys belong to the list (Esc must not also close a dialog).
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowDown') highlight(active + 1);
        else if (e.key === 'ArrowUp') highlight(active - 1);
        else if (e.key === 'Home') highlight(0);
        else if (e.key === 'End') highlight(list.children.length - 1);
        else if (e.key === 'Enter' || e.key === ' ') choose(active);
        else if (printable) typeahead(e.key);
    });

    // Follow programmatic changes: `.value = x`, `.selectedIndex = n`, new options.
    for (const prop of ['value', 'selectedIndex']) {
        const native = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
        Object.defineProperty(select, prop, {
            configurable: true,
            get() { return native.get.call(this); },
            set(v) { native.set.call(this, v); sync(); }
        });
    }
    select.addEventListener('change', sync);
    new MutationObserver(sync).observe(select, { childList: true, subtree: true, characterData: true, attributes: true });

    const api = { wrap, list, close, place };
    sync();
}

function initFileFields() {
    for (const field of document.querySelectorAll('label.rd-filefield')) {
        const input = document.getElementById(field.htmlFor);
        const text = field.querySelector('[data-file-name]');
        if (!input || !text) continue;
        input.addEventListener('change', () => {
            if (input.files?.[0]) text.textContent = input.files[0].name;
        });
        field.addEventListener('keydown', (e) => {
            if (e.key !== 'Enter' && e.key !== ' ') return;
            e.preventDefault();
            input.click();
        });
    }
}

export function initSelects(root = document) {
    root.querySelectorAll('select.rd-select').forEach(enhance);
    initFileFields();

    document.addEventListener('pointerdown', (e) => {
        if (openDropdown && !openDropdown.wrap.contains(e.target)) openDropdown.close();
    }, true);
    const reposition = (e) => {
        if (openDropdown && e?.target !== openDropdown.list) openDropdown.place();
    };
    window.addEventListener('resize', reposition);
    window.addEventListener('scroll', reposition, true);
    window.visualViewport?.addEventListener('resize', reposition);
}

export default initSelects;
