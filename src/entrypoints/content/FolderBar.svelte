<!--
  The bar ChatDock puts above Messenger's chat list: collapse and privacy
  buttons, then one chip per folder. In the collapsed dock it turns into a
  column of round buttons. It also renders the menus (folder picker for a
  chat, folder actions) as popovers, so Messenger's overflow never clips them.
-->
<script lang="ts">
  import { tick } from 'svelte';
  import {
    addThread,
    createFolder,
    deleteFolder,
    moveFolder,
    recolorFolder,
    renameFolder,
    toggleThread,
    MAX_FOLDER_NAME,
    type Folder,
  } from '@/lib/folders';
  import { activeFolderItem, threadNamesItem, updateFolders, updateSettings } from '@/lib/storage';
  import { initials, PALETTE, threadIdFromHref } from '@/lib/text';
  import { ui } from './state.svelte';

  const collapsed = $derived(ui.settings.collapsed);
  const showFolders = $derived(ui.settings.showFolders);
  const active = $derived(ui.folders.find((f) => f.id === ui.activeFolder) ?? null);

  const unreadIn = $derived.by(() => {
    const unread = new Set(ui.rows.filter((r) => r.unread).map((r) => r.threadId));
    const counts: Record<string, number> = {};
    for (const f of ui.folders) counts[f.id] = f.threadIds.filter((t) => unread.has(t)).length;
    return counts;
  });

  /** Chats in the open folder that Messenger has not loaded into the list yet. */
  const notLoaded = $derived.by(() => {
    if (!active) return [];
    const loaded = new Set(ui.rows.map((r) => r.threadId));
    return active.threadIds.filter((t) => !loaded.has(t));
  });

  let creating = $state(false);
  let draft = $state('');
  let createFor: string | null = null;
  let editingId = $state<string | null>(null);
  let editDraft = $state('');
  let dropTarget = $state<string | null>(null);
  let showMissing = $state(false);
  let folderMenu = $state<{ id: string; x: number; y: number } | null>(null);
  let menuDraft = $state('');

  let chatMenuEl = $state<HTMLElement>();
  let folderMenuEl = $state<HTMLElement>();

  // ---------- actions ----------

  function nameOf(threadId: string): string {
    return ui.rows.find((r) => r.threadId === threadId)?.name || ui.threadNames[threadId] || 'Chat';
  }

  async function rememberName(threadId: string) {
    const name = ui.rows.find((r) => r.threadId === threadId)?.name;
    if (name && ui.threadNames[threadId] !== name) {
      await threadNamesItem.setValue({ ...ui.threadNames, [threadId]: name });
    }
  }

  function select(id: string | null) {
    void activeFolderItem.setValue(ui.activeFolder === id ? null : id);
  }

  async function create(name: string, withThread: string | null) {
    await updateFolders((folders) => {
      const next = createFolder(folders, name);
      const made = next.length > folders.length ? next.at(-1) : undefined;
      return made && withThread ? addThread(next, made.id, withThread) : next;
    });
    if (withThread) await rememberName(withThread);
  }

  async function toggleIn(folderId: string, threadId: string) {
    await updateFolders((f) => toggleThread(f, folderId, threadId));
    await rememberName(threadId);
  }

  async function startCreate(forThread: string | null = null) {
    createFor = forThread;
    draft = '';
    creating = true;
    await tick();
  }

  async function submitCreate() {
    const name = draft.trim();
    creating = false;
    if (name) await create(name, createFor);
    createFor = null;
  }

  async function submitRename() {
    if (editingId && editDraft.trim()) await updateFolders((f) => renameFolder(f, editingId!, editDraft));
    editingId = null;
  }

  async function startRename(folder: Folder) {
    // Hide the popover first: hiding it later would pull focus away from the name field.
    if (folderMenuEl?.matches(':popover-open')) folderMenuEl.hidePopover();
    folderMenu = null;
    if (collapsed) await updateSettings({ collapsed: false });
    editDraft = folder.name;
    editingId = folder.id;
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }

  // ---------- drag a chat link onto a chip ----------

  function draggedThread(e: DragEvent): string | null {
    const data = e.dataTransfer;
    if (!data) return null;
    return threadIdFromHref(data.getData('text/uri-list') || data.getData('text/plain'));
  }

  function onDragOver(e: DragEvent, target: string) {
    if (!e.dataTransfer?.types.some((t) => t === 'text/uri-list' || t === 'text/plain')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    dropTarget = target;
  }

  async function onDrop(e: DragEvent, target: string) {
    e.preventDefault();
    dropTarget = null;
    const threadId = draggedThread(e);
    if (!threadId) return;
    if (target === 'new') {
      await startCreate(threadId);
    } else {
      await updateFolders((f) => addThread(f, target, threadId));
      await rememberName(threadId);
    }
  }

  // ---------- popovers ----------

  function place(el: HTMLElement | undefined, x: number, y: number) {
    if (!el) return;
    if (!el.matches(':popover-open')) el.showPopover();
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    el.style.left = `${Math.max(8, Math.min(x, innerWidth - w - 8))}px`;
    el.style.top = `${Math.max(8, Math.min(y, innerHeight - h - 8))}px`;
  }

  function closeChatMenu() {
    ui.menu?.anchor.removeAttribute('aria-expanded');
    ui.menu = null;
  }

  $effect(() => {
    const menu = ui.menu;
    if (menu && chatMenuEl) {
      menuDraft = '';
      place(chatMenuEl, menu.x - 240, menu.y);
    } else if (chatMenuEl?.matches(':popover-open')) {
      chatMenuEl.hidePopover();
    }
  });

  $effect(() => {
    const menu = folderMenu;
    if (menu && folderMenuEl) place(folderMenuEl, menu.x, menu.y);
    else if (folderMenuEl?.matches(':popover-open')) folderMenuEl.hidePopover();
  });

  function openFolderMenu(e: MouseEvent, folder: Folder) {
    e.preventDefault();
    folderMenu = { id: folder.id, x: e.clientX, y: e.clientY };
  }

  // Close popovers on outside clicks and Escape. The listener sits on the page,
  // so clicks inside the shadow root are told apart with composedPath().
  $effect(() => {
    const onDown = (e: PointerEvent) => {
      const path = e.composedPath();
      if (ui.menu && chatMenuEl && !path.includes(chatMenuEl) && !path.includes(ui.menu.anchor)) closeChatMenu();
      if (folderMenu && folderMenuEl && !path.includes(folderMenuEl)) folderMenu = null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      closeChatMenu();
      folderMenu = null;
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  });

  const menuFolder = $derived(folderMenu ? ui.folders.find((f) => f.id === folderMenu!.id) : undefined);
</script>

<div class="bar" class:collapsed role="toolbar" aria-label="ChatDock">
  <div class="controls">
    <button
      class="icon"
      title={collapsed ? 'Expand chat list (Alt+Shift+C)' : 'Collapse chat list (Alt+Shift+C)'}
      aria-label={collapsed ? 'Expand chat list' : 'Collapse chat list'}
      aria-pressed={collapsed}
      onclick={() => updateSettings({ collapsed: !collapsed })}
    >
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        {#if collapsed}
          <path fill="currentColor" d="M3 4.75A.75.75 0 0 1 3.75 4h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 4.75m0 10.5a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75m9.03-8.28a.75.75 0 0 1 1.06 0l2.5 2.5a.75.75 0 0 1 0 1.06l-2.5 2.5a.75.75 0 1 1-1.06-1.06l1.22-1.22H3.75a.75.75 0 0 1 0-1.5h9.5l-1.22-1.22a.75.75 0 0 1 0-1.06" />
        {:else}
          <path fill="currentColor" d="M3 4.75A.75.75 0 0 1 3.75 4h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 4.75m0 10.5a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75a.75.75 0 0 1-.75-.75m4.97-8.28a.75.75 0 0 1 0 1.06L6.75 9.25h9.5a.75.75 0 0 1 0 1.5h-9.5l1.22 1.22a.75.75 0 1 1-1.06 1.06l-2.5-2.5a.75.75 0 0 1 0-1.06l2.5-2.5a.75.75 0 0 1 1.06 0" />
        {/if}
      </svg>
    </button>
    <button
      class="icon"
      class:on={ui.settings.privacy}
      title={ui.settings.privacy ? 'Show chat photos (Alt+Shift+P)' : 'Hide chat photos (Alt+Shift+P)'}
      aria-label="Privacy mode"
      aria-pressed={ui.settings.privacy}
      onclick={() => updateSettings({ privacy: !ui.settings.privacy })}
    >
      <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
        {#if ui.settings.privacy}
          <path fill="currentColor" d="M2.22 2.22a.75.75 0 0 1 1.06 0l14.5 14.5a.75.75 0 1 1-1.06 1.06l-2.4-2.4A8.6 8.6 0 0 1 10 16.5c-4.1 0-7.06-2.8-8.33-5.6a2.1 2.1 0 0 1 0-1.8 10 10 0 0 1 2.85-3.7L2.22 3.28a.75.75 0 0 1 0-1.06m3.37 4.43a8.5 8.5 0 0 0-2.55 3.08.6.6 0 0 0 0 .54C4.1 12.6 6.6 15 10 15a7 7 0 0 0 3.25-.79l-1.6-1.6A3 3 0 0 1 7.4 8.35zM10 3.5c4.1 0 7.06 2.8 8.33 5.6a2.1 2.1 0 0 1 0 1.8 10 10 0 0 1-1.7 2.47l-1.06-1.06a8.4 8.4 0 0 0 1.39-2.04.6.6 0 0 0 0-.54C15.9 7.4 13.4 5 10 5q-.9 0-1.73.2L7.06 3.98A8.7 8.7 0 0 1 10 3.5" />
        {:else}
          <path fill="currentColor" d="M10 5c-3.4 0-5.9 2.4-6.96 4.73a.6.6 0 0 0 0 .54C4.1 12.6 6.6 15 10 15s5.9-2.4 6.96-4.73a.6.6 0 0 0 0-.54C15.9 7.4 13.4 5 10 5m-8.33 4.1C2.94 6.3 5.9 3.5 10 3.5s7.06 2.8 8.33 5.6c.27.58.27 1.22 0 1.8C17.06 13.7 14.1 16.5 10 16.5s-7.06-2.8-8.33-5.6a2.1 2.1 0 0 1 0-1.8M10 8.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3M7 10a3 3 0 1 1 6 0 3 3 0 0 1-6 0" />
        {/if}
      </svg>
    </button>
  </div>

  {#if showFolders}
    <div class="sep" aria-hidden="true"></div>
    <div class="chips" role="tablist" aria-label="Folders">
      <button
        class="chip"
        class:selected={!active}
        role="tab"
        aria-selected={!active}
        title="All chats"
        onclick={() => select(null)}
      >
        {#if collapsed}
          <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M4 5a1 1 0 1 1-2 0 1 1 0 0 1 2 0m2.75-.75a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5zm0 5a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5zm0 5a.75.75 0 0 0 0 1.5h10.5a.75.75 0 0 0 0-1.5zM3 11a1 1 0 1 0 0-2 1 1 0 0 0 0 2m1 4a1 1 0 1 1-2 0 1 1 0 0 1 2 0" /></svg>
        {:else}
          All
        {/if}
      </button>

      {#each ui.folders as folder (folder.id)}
        {#if editingId === folder.id && !collapsed}
          <input
            class="chip-input"
            maxlength={MAX_FOLDER_NAME}
            bind:value={editDraft}
            use:focusOnMount
            onkeydown={(e) => {
              if (e.key === 'Enter') submitRename();
              if (e.key === 'Escape') editingId = null;
            }}
            onblur={submitRename}
            aria-label="Folder name"
          />
        {:else}
          <button
            class="chip"
            class:selected={active?.id === folder.id}
            class:drop={dropTarget === folder.id}
            role="tab"
            aria-selected={active?.id === folder.id}
            style:--folder={folder.color}
            title={`${folder.name} · ${folder.threadIds.length} chat${folder.threadIds.length === 1 ? '' : 's'}. Right-click for options.`}
            onclick={() => select(folder.id)}
            oncontextmenu={(e) => openFolderMenu(e, folder)}
            ondragover={(e) => onDragOver(e, folder.id)}
            ondragleave={() => (dropTarget = null)}
            ondrop={(e) => onDrop(e, folder.id)}
          >
            {#if collapsed}
              <span class="bubble">{initials(folder.name, 1)}</span>
            {:else}
              <span class="dot" aria-hidden="true"></span>
              <span class="label">{folder.name}</span>
            {/if}
            {#if unreadIn[folder.id]}
              <span class="count" aria-label={`${unreadIn[folder.id]} unread`}>{unreadIn[folder.id]}</span>
            {/if}
          </button>
        {/if}
      {/each}

      {#if creating && !collapsed}
        <input
          class="chip-input"
          placeholder="Folder name"
          maxlength={MAX_FOLDER_NAME}
          bind:value={draft}
          use:focusOnMount
          onkeydown={(e) => {
            if (e.key === 'Enter') submitCreate();
            if (e.key === 'Escape') creating = false;
          }}
          onblur={submitCreate}
          aria-label="New folder name"
        />
      {:else}
        <button
          class="chip add"
          class:drop={dropTarget === 'new'}
          title="New folder (or drop a chat here)"
          aria-label="New folder"
          onclick={() => (collapsed ? updateSettings({ collapsed: false }).then(() => startCreate()) : startCreate())}
          ondragover={(e) => onDragOver(e, 'new')}
          ondragleave={() => (dropTarget = null)}
          ondrop={(e) => onDrop(e, 'new')}
        >
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M10 3.5a.75.75 0 0 1 .75.75v5h5a.75.75 0 0 1 0 1.5h-5v5a.75.75 0 0 1-1.5 0v-5h-5a.75.75 0 0 1 0-1.5h5v-5A.75.75 0 0 1 10 3.5" /></svg>
        </button>
      {/if}
    </div>

    {#if active && !collapsed}
      {#if active.threadIds.length === 0}
        <p class="hint">No chats in “{active.name}” yet. Hover a chat and press the folder button, or drag a chat onto the folder.</p>
      {:else if notLoaded.length}
        <div class="missing">
          <button class="link" onclick={() => (showMissing = !showMissing)} aria-expanded={showMissing}>
            {notLoaded.length} more {notLoaded.length === 1 ? 'chat' : 'chats'} in this folder {notLoaded.length === 1 ? "isn't" : "aren't"} loaded yet
          </button>
          {#if showMissing}
            <ul>
              {#each notLoaded as threadId (threadId)}
                <li><a href={`https://www.messenger.com/t/${threadId}/`}>{nameOf(threadId)}</a></li>
              {/each}
            </ul>
          {/if}
        </div>
      {/if}
    {/if}
  {/if}
</div>

<!-- Folder picker for one chat, opened by the folder button on a chat row. -->
<div class="menu" popover="manual" bind:this={chatMenuEl} role="menu" aria-label="Folders for this chat">
  {#if ui.menu}
    {@const threadId = ui.menu.threadId}
    <div class="menu-title">{nameOf(threadId)}</div>
    {#each ui.folders as folder (folder.id)}
      {@const inFolder = folder.threadIds.includes(threadId)}
      <button
        class="menu-item"
        role="menuitemcheckbox"
        aria-checked={inFolder}
        onclick={() => toggleIn(folder.id, threadId)}
      >
        <span class="swatch" style:background={folder.color}></span>
        <span class="grow">{folder.name}</span>
        {#if inFolder}
          <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M16.03 5.47a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06l2.97 2.97 6.97-6.97a.75.75 0 0 1 1.06 0" /></svg>
        {/if}
      </button>
    {:else}
      <p class="menu-empty">No folders yet.</p>
    {/each}
    <form
      class="menu-new"
      onsubmit={async (e) => {
        e.preventDefault();
        if (menuDraft.trim()) await create(menuDraft, threadId);
        menuDraft = '';
      }}
    >
      <input placeholder="New folder…" maxlength={MAX_FOLDER_NAME} bind:value={menuDraft} aria-label="New folder name" />
      <button type="submit" disabled={!menuDraft.trim()}>Add</button>
    </form>
  {/if}
</div>

<!-- Actions for one folder, opened by right-clicking its chip. -->
<div class="menu" popover="manual" bind:this={folderMenuEl} role="menu" aria-label="Folder options">
  {#if menuFolder}
    {@const f = menuFolder}
    <div class="menu-title">{f.name}</div>
    <div class="swatches" role="group" aria-label="Folder color">
      {#each PALETTE as color (color)}
        <button
          class="swatch big"
          class:picked={f.color === color}
          style:background={color}
          aria-label={`Color ${color}`}
          aria-pressed={f.color === color}
          onclick={() => updateFolders((list) => recolorFolder(list, f.id, color))}
        ></button>
      {/each}
    </div>
    <button
      class="menu-item"
      role="menuitem"
      onclick={() => startRename(f)}>Rename</button
    >
    <button class="menu-item" role="menuitem" onclick={() => updateFolders((list) => moveFolder(list, f.id, -1))}>Move left</button>
    <button class="menu-item" role="menuitem" onclick={() => updateFolders((list) => moveFolder(list, f.id, 1))}>Move right</button>
    <button
      class="menu-item danger"
      role="menuitem"
      onclick={() => {
        folderMenu = null;
        if (confirm(`Delete the folder “${f.name}”? The chats stay in Messenger.`)) {
          void updateFolders((list) => deleteFolder(list, f.id));
        }
      }}>Delete folder</button
    >
  {/if}
</div>

<style>
  :host {
    display: block;
  }

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
    color: inherit;
  }

  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px;
    padding: 6px 12px 8px;
    color: var(--primary-text, #050505);
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    font-size: 13px;
    line-height: 1.2;
  }

  .controls {
    display: flex;
    gap: 2px;
  }

  .sep {
    width: 1px;
    height: 24px;
    background: var(--divider, #ced0d4);
  }

  .icon {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: transparent;
    color: var(--secondary-icon, #65676b);
    cursor: pointer;
  }

  .icon:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .icon.on {
    color: var(--accent, #0866ff);
  }

  .chips {
    display: flex;
    flex: 1;
    gap: 6px;
    min-width: 0;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .chip {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    height: 32px;
    max-width: 160px;
    padding: 0 12px;
    border: 0;
    border-radius: 16px;
    background: var(--secondary-button-background, rgb(0 0 0 / 0.05));
    font-weight: 600;
    cursor: pointer;
    white-space: nowrap;
  }

  .chip:hover {
    filter: brightness(1.08);
  }

  .chip.selected {
    background: color-mix(in srgb, var(--accent, #0866ff) 18%, transparent);
    color: var(--accent, #0866ff);
  }

  .chip.drop {
    outline: 2px dashed var(--accent, #0866ff);
    outline-offset: 1px;
  }

  .chip.add {
    width: 32px;
    padding: 0;
    justify-content: center;
    color: var(--secondary-icon, #65676b);
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dot {
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--folder);
  }

  .count {
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--accent, #0866ff);
    color: #fff;
    font-size: 11px;
    line-height: 18px;
    text-align: center;
  }

  .chip-input {
    flex: none;
    width: 130px;
    height: 32px;
    padding: 0 12px;
    border: 2px solid var(--accent, #0866ff);
    border-radius: 16px;
    background: var(--messenger-card-background, #fff);
    outline: none;
  }

  .hint,
  .missing {
    flex-basis: 100%;
    margin: 0;
    color: var(--secondary-text, #65676b);
    font-size: 12px;
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--accent, #0866ff);
    cursor: pointer;
  }

  .missing ul {
    margin: 4px 0 0;
    padding: 0 0 0 16px;
  }

  .missing a {
    color: var(--primary-text, #050505);
  }

  /* ---------- Collapsed dock: one column of round buttons ---------- */

  .collapsed {
    flex-direction: column;
    flex-wrap: nowrap;
    padding: 8px 0;
  }

  .collapsed .controls,
  .collapsed .chips {
    flex-direction: column;
    align-items: center;
    overflow: visible;
  }

  .collapsed .sep {
    width: 32px;
    height: 1px;
  }

  .collapsed .chip {
    position: relative;
    width: 44px;
    height: 44px;
    padding: 0;
    justify-content: center;
    border-radius: 50%;
  }

  .collapsed .chip:not(.add):not(:first-child) {
    background: transparent;
  }

  .bubble {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--folder);
    color: #fff;
    font-size: 16px;
  }

  .collapsed .chip.selected .bubble {
    box-shadow:
      0 0 0 2px var(--messenger-card-background, #fff),
      0 0 0 4px var(--accent, #0866ff);
  }

  .collapsed .count {
    position: absolute;
    top: -2px;
    right: -4px;
    box-shadow: 0 0 0 2px var(--messenger-card-background, #fff);
  }

  /* ---------- Popover menus ---------- */

  .menu {
    position: fixed;
    inset: auto;
    width: 240px;
    max-height: min(420px, 80vh);
    margin: 0;
    padding: 8px;
    overflow-y: auto;
    border: 1px solid var(--media-inner-border, rgb(0 0 0 / 0.1));
    border-radius: 12px;
    background: var(--popover-background, #fff);
    color: var(--primary-text, #050505);
    box-shadow: 0 12px 28px 0 var(--shadow-2, rgb(0 0 0 / 0.2)), 0 2px 4px 0 rgb(0 0 0 / 0.1);
    font-family: system-ui, -apple-system, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
    font-size: 14px;
  }

  .menu-title {
    padding: 4px 8px 8px;
    overflow: hidden;
    color: var(--secondary-text, #65676b);
    font-size: 12px;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    padding: 8px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    text-align: start;
    cursor: pointer;
  }

  .menu-item:hover,
  .menu-item:focus-visible {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
    outline: none;
  }

  .menu-item svg {
    color: var(--accent, #0866ff);
  }

  .menu-item.danger {
    color: var(--error-text, #f02849);
  }

  .grow {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .menu-empty {
    margin: 0;
    padding: 4px 8px;
    color: var(--secondary-text, #65676b);
  }

  .swatch {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 5px;
    padding: 0 8px 8px;
  }

  .swatch.big {
    width: 20px;
    height: 20px;
    padding: 0;
    border: 0;
    cursor: pointer;
  }

  .swatch.big.picked {
    box-shadow:
      0 0 0 2px var(--popover-background, #fff),
      0 0 0 4px var(--primary-text, #050505);
  }

  .menu-new {
    display: flex;
    gap: 6px;
    margin-top: 6px;
    padding-top: 8px;
    border-top: 1px solid var(--divider, #ced0d4);
  }

  .menu-new input {
    flex: 1;
    min-width: 0;
    height: 32px;
    padding: 0 10px;
    border: 1px solid var(--divider, #ced0d4);
    border-radius: 16px;
    background: var(--comment-background, rgb(0 0 0 / 0.04));
    outline: none;
  }

  .menu-new input:focus {
    border-color: var(--accent, #0866ff);
  }

  .menu-new button {
    height: 32px;
    padding: 0 12px;
    border: 0;
    border-radius: 16px;
    background: var(--accent, #0866ff);
    color: #fff;
    font-weight: 600;
    cursor: pointer;
  }

  .menu-new button:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
