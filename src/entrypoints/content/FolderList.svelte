<!--
  The open folder's chats, drawn over Messenger's list in Messenger's own row
  layout. Messenger only renders the rows near its scroll position and loads
  older chats as you scroll, so filtering its list would miss chats. This list
  is built from every chat seen since the page loaded (kept in memory) and the
  names saved with the folder, so every chat in the folder is always listed.

  Rows reorder with a spring when a new message moves a chat up, and fade in
  and out when you switch between folders.
-->
<script lang="ts">
  import { flip } from 'svelte/animate';
  import { SvelteSet } from 'svelte/reactivity';
  import { ms, smooth, spring } from '@/lib/motion';
  import { sortByOrder } from '@/lib/order';
  import { initials } from '@/lib/text';
  import { openChat } from './actions';
  import { cardPosition, hoverEnter, hoverLeave } from './hover';
  import { ui, type RowInfo } from './state.svelte';

  const folder = $derived(ui.folders.find((f) => f.id === ui.activeFolder) ?? null);
  const collapsed = $derived(ui.settings.collapsed);
  const s = $derived(ui.settings);

  const members = $derived.by((): RowInfo[] => {
    if (!folder) return [];
    return sortByOrder(folder.threadIds, ui.order).map((id) => {
      const seen = Object.hasOwn(ui.seen, id) ? ui.seen[id] : undefined;
      if (seen) return seen;
      return {
        threadId: id,
        name: (Object.hasOwn(ui.threadNames, id) && ui.threadNames[id]) || 'Chat',
        unread: false,
        text: '',
        time: '',
        ago: '',
        photos: [],
        path: `/t/${encodeURIComponent(id)}/`,
      };
    });
  });

  /** Photo URLs that failed to load (Messenger's photo links expire); those chats show initials. */
  const broken = new SvelteSet<string>();

  let panelEl = $state<HTMLElement>();

  function rowIn(_node: Element, { index }: { index: number }) {
    return {
      delay: ms(Math.min(index, 12) * 24),
      duration: ms(460),
      easing: smooth,
      css: (t: number, u: number) => `opacity: ${t}; transform: translateY(${u * 10}px) scale(${0.97 + 0.03 * t})`,
    };
  }

  function rowOut(_node: Element) {
    return {
      duration: ms(220),
      easing: smooth,
      css: (t: number) => `opacity: ${t}; transform: scale(${0.96 + 0.04 * t})`,
    };
  }

  function pop(_node: Element) {
    return {
      duration: ms(480),
      easing: spring,
      css: (t: number) => `transform: scale(${t})`,
    };
  }

  function photosOf(m: RowInfo) {
    return m.photos.filter((src) => !broken.has(src));
  }

  function onClick(e: MouseEvent, m: RowInfo) {
    // Ctrl, Cmd, Shift or middle click keep the browser's own link behavior (new tab or window).
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    hoverLeave();
    openChat(m.threadId, m.path);
  }

  function onContextMenu(e: MouseEvent, m: RowInfo) {
    if (e.shiftKey && e.button === 2) return;
    e.preventDefault();
    hoverLeave();
    let { clientX: x, clientY: y } = e;
    if (!x && !y) {
      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
      x = r.left + 24;
      y = r.bottom;
    }
    ui.picker = { threadId: m.threadId, x, y };
  }

  function triggerHover(row: HTMLElement, m: RowInfo) {
    if (!ui.settings.hoverPreview || !panelEl) return;
    hoverEnter(m.threadId, () => {
      if (!row.isConnected || !panelEl || !panelEl.isConnected) return null;
      const live = (Object.hasOwn(ui.seen, m.threadId) ? ui.seen[m.threadId] : undefined) ?? m;
      return {
        threadId: m.threadId,
        name: live.name,
        text: live.text,
        time: live.time,
        unread: live.unread,
        ...cardPosition(row.getBoundingClientRect(), panelEl.getBoundingClientRect()),
      };
    });
  }

  function onEnter(e: PointerEvent, m: RowInfo) {
    if (e.pointerType === 'touch') return;
    triggerHover(e.currentTarget as HTMLElement, m);
  }

  function onFocus(e: FocusEvent, m: RowInfo) {
    const row = e.currentTarget as HTMLElement;
    if (row.matches(':focus-visible')) triggerHover(row, m);
  }
</script>

{#if folder && ui.panel}
  {@const p = ui.panel}
  <div
    class="panel"
    class:collapsed
    bind:this={panelEl}
    style:left="{p.x}px"
    style:top="{p.y}px"
    style:width="{p.width}px"
    style:height="{p.height}px"
    style:padding-inline="{p.start}px {p.end}px"
    role="list"
    aria-label="Chats in {folder.name}"
    onpointerleave={hoverLeave}
    onscroll={hoverLeave}
  >
    {#each members as m, i (m.threadId)}
      {@const photos = photosOf(m)}
      {@const glass = s.initialsStyle === 'glass' && photos.length > 0}
      {@const fallbackStyle = s.initialsStyle === 'glass' ? 'neutral' : s.initialsStyle}
      {@const initialsClass = glass ? 'glass' : s.privacy ? fallbackStyle : 'neutral'}
      <div
        class="item"
        role="listitem"
        animate:flip={{ duration: (d) => ms(Math.min(620, 320 + d / 3)), easing: spring }}
        in:rowIn={{ index: i }}
        out:rowOut
      >
        <a
          class="row"
          class:current={ui.current === m.threadId}
          class:unread={m.unread}
          href={m.path}
          aria-label={collapsed ? (m.unread ? `${m.name}, unread` : m.name) : undefined}
          aria-current={ui.current === m.threadId ? 'page' : undefined}
          title={collapsed && !s.hoverPreview ? m.name : undefined}
          onclick={(e) => onClick(e, m)}
          oncontextmenu={(e) => onContextMenu(e, m)}
          onpointerenter={(e) => onEnter(e, m)}
          onfocusin={(e) => onFocus(e, m)}
          onfocusout={hoverLeave}
        >
          <span class="avatar" class:pair={photos.length > 1}>
            {#each photos as src, j (src)}
              <img
                class="photo p{j}"
                {src}
                alt=""
                referrerpolicy="origin-when-cross-origin"
                decoding="async"
                draggable="false"
                onerror={() => broken.add(src)}
              />
            {/each}
            <span
              class="initials {initialsClass}"
              class:shown={s.privacy || photos.length === 0}
              class:solid={!glass}
              aria-hidden="true">{initials(m.name)}</span
            >
            {#if collapsed && m.unread}<span class="badge-dot" transition:pop aria-hidden="true"></span>{/if}
          </span>
          {#if !collapsed}
            <span class="text">
              <span class="name" class:blur={s.blurNames}>{m.name}</span>
              {#if m.text || m.ago}
                <span class="line" class:blur={s.blurPreviews}>
                  <span class="msg">{m.text}</span>
                  {#if m.ago}<span class="ago" title={m.time || undefined}>&nbsp;· {m.ago}</span>{/if}
                </span>
              {/if}
            </span>
            {#if m.unread}<span class="dot" transition:pop role="img" aria-label="Unread"></span>{/if}
          {/if}
        </a>
      </div>
    {:else}
      {#if collapsed}
        <div class="empty compact" title="No chats in {folder.name} yet" aria-label="No chats in {folder.name} yet">
          <span aria-hidden="true">—</span>
        </div>
      {:else}
        <div class="empty" in:rowIn={{ index: 0 }}>
          <p class="empty-title">No chats in {folder.name} yet</p>
          <p>Right-click a chat under All to add it, or drag it onto the folder.</p>
        </div>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .panel {
    position: absolute;
    z-index: 1;
    box-sizing: border-box;
    padding-bottom: 8px;
    overflow-x: hidden;
    overflow-y: auto;
    overscroll-behavior: contain;
    color: var(--primary-text, #050505);
    font-family: inherit;
    scrollbar-width: thin;
    scrollbar-color: var(--scrollbar-thumb-color, rgb(0 0 0 / 0.2)) transparent;
  }

  .panel.collapsed {
    scrollbar-width: none;
  }

  .item {
    position: relative;
  }

  /* Messenger's row: 72px, 8px padding, a 56px photo, text 12px to its right. */
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    height: 72px;
    padding: 0 8px;
    border-radius: 8px;
    color: inherit;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color 0.2s var(--mce-smooth),
      transform 0.45s var(--mce-spring);
  }

  .row:hover {
    background-color: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .row:active {
    transform: scale(0.985);
    transition-duration: 0.12s;
  }

  .row:focus-visible {
    outline: 2px solid var(--accent, #0866ff);
    outline-offset: -2px;
  }

  .row.current {
    background-color: color-mix(in srgb, var(--accent, #0866ff) 10%, transparent);
  }

  .collapsed .row {
    justify-content: center;
    padding: 0;
  }

  /* ---------- photo, or initials ---------- */

  .avatar {
    position: relative;
    flex: none;
    width: 56px;
    height: 56px;
  }

  .photo {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    object-fit: cover;
  }

  /* Group chats: two photos, like Messenger draws them. */
  .pair .photo {
    width: 40px;
    height: 40px;
  }

  .pair .p0 {
    inset: 0 0 auto auto;
  }

  .pair .p1 {
    inset: auto auto 0 0;
    box-shadow: 0 0 0 2px var(--messenger-card-background, #fff);
  }

  .initials {
    position: absolute;
    inset: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
    letter-spacing: 0.01em;
    opacity: 0;
    visibility: hidden;
    user-select: none;
    transition:
      opacity 0.34s var(--mce-smooth),
      visibility 0s linear 0.34s;
  }

  .initials.shown {
    opacity: 1;
    visibility: visible;
    transition-delay: 0s;
  }

  /* Solid styles cover the photo fully. */
  .initials.solid.shown ~ .photo,
  .avatar:has(.initials.solid.shown) .photo {
    visibility: hidden;
    transition: visibility 0s linear 0.34s;
  }

  .initials.glass {
    background-color: rgb(255 255 255 / 0.12);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
    color: #fff;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
  }

  /* Glass blurs the photo itself (cheaper than a backdrop blur), clipped to its circle. */
  .photo {
    transition: filter 0.5s var(--mce-smooth);
  }

  .avatar:has(.initials.glass.shown) .photo {
    filter: blur(12px) saturate(1.4) brightness(0.8);
    clip-path: circle(50%);
  }

  .initials.neutral {
    background-color: color-mix(in srgb, var(--primary-text, #050505) 12%, var(--messenger-card-background, #fff));
    color: var(--secondary-text, #65676b);
  }

  .initials.accent {
    background-color: var(--primary-deemphasized-button-background, #ebf5ff);
    color: var(--primary-deemphasized-button-text, #0064d1);
  }

  .initials.custom {
    background-color: var(--mce-initials-bg, #0866ff);
    color: var(--mce-initials-fg, #fff);
  }

  /* ---------- text ---------- */

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 3px;
    min-width: 0;
    /* Messenger sets the two lines 3px above center. */
    margin-bottom: 6px;
  }

  .name,
  .line {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .name {
    font-size: 15px;
    font-weight: 500;
    line-height: 20px;
  }

  .line {
    display: flex;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
    line-height: 16px;
  }

  .msg {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ago {
    flex: none;
  }

  .unread .name {
    font-weight: 600;
  }

  .unread .msg {
    color: var(--primary-text, #050505);
    font-weight: 700;
  }

  .blur {
    filter: blur(5px);
    transition: filter 0.3s var(--mce-smooth);
  }

  .row:hover .blur,
  .row:focus-visible .blur {
    filter: none;
  }

  /* Messenger's unread dot. */
  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--accent, #0866ff);
  }

  .badge-dot {
    position: absolute;
    top: 2px;
    inset-inline-end: -2px;
    z-index: 1;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--accent, #0866ff);
    box-shadow: 0 0 0 3px var(--messenger-card-background, #fff);
  }

  .empty {
    padding: 24px 16px;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
    line-height: 1.4;
    text-align: center;
  }

  .empty.compact {
    padding: 16px 4px;
    font-size: 15px;
  }

  .empty p {
    margin: 0;
  }

  .empty-title {
    margin-bottom: 4px !important;
    color: var(--primary-text, #050505);
    font-size: 15px;
    font-weight: 600;
  }

  @media (prefers-reduced-motion: reduce) {
    .row,
    .initials,
    .photo,
    .avatar:has(.initials.solid.shown) .photo,
    .avatar:has(.initials.glass.shown) .photo,
    .blur {
      transition: none;
    }
  }
</style>
