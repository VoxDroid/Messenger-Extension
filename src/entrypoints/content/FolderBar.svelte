<!--
  Folder tabs above Messenger's chat list, styled like Messenger's own filter
  tabs. In the collapsed dock they become a column of round folder badges.
  Also renders the popovers: the folder menu for one chat (right-click a chat),
  the options for one folder (right-click a tab) and the hover card. Popovers
  sit in the top layer, so Messenger's scroll containers never clip them.
-->
<script lang="ts">
  import { deleteFolder, moveFolder, recolorFolder, renameFolder, MAX_FOLDER_NAME, type Folder } from '@/lib/folders';
  import { activeFolderItem, updateFolders, updateSettings } from '@/lib/storage';
  import { initials, PALETTE, threadIdFromHref } from '@/lib/text';
  import { addToFolder, createFolderWith, hidePopover, nameOf, placePopover, toggleInFolder } from './actions';
  import HoverCard from './HoverCard.svelte';
  import { ui } from './state.svelte';

  const collapsed = $derived(ui.settings.collapsed);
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
  let pickerDraft = $state('');

  let pickerEl = $state<HTMLElement>();
  let folderMenuEl = $state<HTMLElement>();

  const menuFolder = $derived(folderMenu ? ui.folders.find((f) => f.id === folderMenu!.id) : undefined);

  function select(id: string | null) {
    void activeFolderItem.setValue(ui.activeFolder === id ? null : id);
  }

  async function startCreate(forThread: string | null = null) {
    if (collapsed) await updateSettings({ collapsed: false });
    createFor = forThread;
    draft = '';
    creating = true;
  }

  async function submitCreate() {
    if (!creating) return;
    creating = false;
    if (draft.trim()) await createFolderWith(draft, createFor);
    createFor = null;
  }

  async function submitRename() {
    const id = editingId;
    editingId = null;
    if (id && editDraft.trim()) await updateFolders((f) => renameFolder(f, id, editDraft));
  }

  async function startRename(folder: Folder) {
    // Hide the popover first: hiding it later would pull focus away from the name field.
    hidePopover(folderMenuEl);
    folderMenu = null;
    if (collapsed) await updateSettings({ collapsed: false });
    editDraft = folder.name;
    editingId = folder.id;
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }

  // ---------- drag a chat onto a folder ----------

  function onDragOver(e: DragEvent, target: string) {
    if (!e.dataTransfer?.types.some((t) => t === 'text/uri-list' || t === 'text/plain')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    dropTarget = target;
  }

  async function onDrop(e: DragEvent, target: string) {
    e.preventDefault();
    dropTarget = null;
    const data = e.dataTransfer;
    const threadId = data && threadIdFromHref(data.getData('text/uri-list') || data.getData('text/plain'));
    if (!threadId) return;
    if (target === 'new') await startCreate(threadId);
    else await addToFolder(target, threadId);
  }

  // ---------- popovers ----------

  function closePicker() {
    ui.picker = null;
  }

  $effect(() => {
    const picker = ui.picker;
    if (picker && pickerEl) {
      pickerDraft = '';
      placePopover(pickerEl, picker.x, picker.y);
      pickerEl.querySelector<HTMLElement>('.item, .field')?.focus({ preventScroll: true });
    } else {
      hidePopover(pickerEl);
      document.querySelectorAll('[data-mce-menu-open]').forEach((el) => el.removeAttribute('data-mce-menu-open'));
    }
  });

  $effect(() => {
    if (folderMenu && folderMenuEl) placePopover(folderMenuEl, folderMenu.x, folderMenu.y);
    else hidePopover(folderMenuEl);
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
      if (ui.picker && pickerEl && !path.includes(pickerEl)) closePicker();
      if (folderMenu && folderMenuEl && !path.includes(folderMenuEl)) folderMenu = null;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      closePicker();
      folderMenu = null;
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  });
</script>

{#if ui.settings.showFolders}
  <div class="bar" class:collapsed>
    <div class="tabs" role="tablist" aria-label="Folders">
      <button class="tab all" class:selected={!active} role="tab" aria-selected={!active} title="All chats" onclick={() => select(null)}>
        {#if collapsed}
          <span class="badge all-badge" aria-hidden="true">
            <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M3 4.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5m3.75.5h10.5a.75.75 0 0 1 0 1.5H6.75a.75.75 0 0 1 0-1.5M3 8.75a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5m3.75.5h10.5a.75.75 0 0 1 0 1.5H6.75a.75.75 0 0 1 0-1.5M3 13.25a1.25 1.25 0 1 1 0 2.5 1.25 1.25 0 0 1 0-2.5m3.75.5h10.5a.75.75 0 0 1 0 1.5H6.75a.75.75 0 0 1 0-1.5" /></svg>
          </span>
          <span class="sr">All chats</span>
        {:else}
          All
        {/if}
      </button>

      {#each ui.folders as folder (folder.id)}
        {#if editingId === folder.id && !collapsed}
          <input
            class="tab-input"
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
            class="tab"
            class:selected={active?.id === folder.id}
            class:drop={dropTarget === folder.id}
            role="tab"
            aria-selected={active?.id === folder.id}
            style:--folder={folder.color}
            title={`${folder.name} · ${folder.threadIds.length} ${folder.threadIds.length === 1 ? 'chat' : 'chats'}`}
            onclick={() => select(folder.id)}
            oncontextmenu={(e) => openFolderMenu(e, folder)}
            ondragover={(e) => onDragOver(e, folder.id)}
            ondragleave={() => (dropTarget = null)}
            ondrop={(e) => onDrop(e, folder.id)}
          >
            {#if collapsed}
              <span class="badge" aria-hidden="true">{initials(folder.name, 1)}</span>
              <span class="sr">{folder.name}</span>
            {:else}
              <span class="dot" aria-hidden="true"></span>
              <span class="label">{folder.name}</span>
            {/if}
            {#if unreadIn[folder.id]}
              <span class="count">{unreadIn[folder.id]}<span class="sr"> unread</span></span>
            {/if}
          </button>
        {/if}
      {/each}

      {#if collapsed}
        <!-- New folders are named in the full-width bar; the dock only lists them. -->
      {:else if creating}
        <input
          class="tab-input"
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
          class="add"
          class:drop={dropTarget === 'new'}
          title="New folder"
          aria-label="New folder"
          onclick={() => startCreate()}
          ondragover={(e) => onDragOver(e, 'new')}
          ondragleave={() => (dropTarget = null)}
          ondrop={(e) => onDrop(e, 'new')}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M10 3.5a.75.75 0 0 1 .75.75v5h5a.75.75 0 0 1 0 1.5h-5v5a.75.75 0 0 1-1.5 0v-5h-5a.75.75 0 0 1 0-1.5h5v-5A.75.75 0 0 1 10 3.5" /></svg>
        </button>
      {/if}
    </div>

    {#if active && !collapsed}
      {#if active.threadIds.length === 0}
        <p class="note">No chats in {active.name} yet. Right-click a chat to add it, or drag it onto the folder.</p>
      {:else if notLoaded.length}
        <div class="note">
          <button class="link" onclick={() => (showMissing = !showMissing)} aria-expanded={showMissing}>
            {notLoaded.length} more {notLoaded.length === 1 ? "chat isn't" : "chats aren't"} loaded yet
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
  </div>
{/if}

<!-- Folder menu for one chat, opened by right-clicking it. -->
<div class="pop" popover="manual" bind:this={pickerEl} role="menu" aria-label="Folders for this chat">
  {#if ui.picker}
    {@const threadId = ui.picker.threadId}
    <div class="pop-title">Folders for {nameOf(threadId)}</div>
    {#each ui.folders as folder (folder.id)}
      {@const inFolder = folder.threadIds.includes(threadId)}
      <button class="item" role="menuitemcheckbox" aria-checked={inFolder} onclick={() => toggleInFolder(folder.id, threadId)}>
        <span class="item-badge" style:background={folder.color} aria-hidden="true">{initials(folder.name, 1)}</span>
        <span class="grow">{folder.name}</span>
        {#if inFolder}
          <svg class="check" viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M16.03 5.47a.75.75 0 0 1 0 1.06l-7.5 7.5a.75.75 0 0 1-1.06 0l-3.5-3.5a.75.75 0 1 1 1.06-1.06l2.97 2.97 6.97-6.97a.75.75 0 0 1 1.06 0" /></svg>
        {/if}
      </button>
    {/each}
    <form
      class="pop-new"
      class:solo={!ui.folders.length}
      onsubmit={async (e) => {
        e.preventDefault();
        if (pickerDraft.trim()) await createFolderWith(pickerDraft, threadId);
        pickerDraft = '';
      }}
    >
      <input class="field" placeholder="New folder" maxlength={MAX_FOLDER_NAME} bind:value={pickerDraft} aria-label="New folder name" />
      <button class="btn primary" type="submit" disabled={!pickerDraft.trim()}>Add</button>
    </form>
    <p class="pop-hint">Shift + right-click for the browser menu</p>
  {/if}
</div>

<!-- Options for one folder, opened by right-clicking its tab. -->
<div class="pop" popover="manual" bind:this={folderMenuEl} role="menu" aria-label="Folder options">
  {#if menuFolder}
    {@const f = menuFolder}
    <div class="pop-title">{f.name}</div>
    <div class="swatches" role="group" aria-label="Folder color">
      {#each PALETTE as color (color)}
        <button
          class="swatch"
          class:picked={f.color === color}
          style:background={color}
          aria-label={`Color ${color}`}
          aria-pressed={f.color === color}
          onclick={() => updateFolders((list) => recolorFolder(list, f.id, color))}
        ></button>
      {/each}
    </div>
    <button class="item" role="menuitem" onclick={() => startRename(f)}>Rename</button>
    <button class="item" role="menuitem" onclick={() => updateFolders((list) => moveFolder(list, f.id, -1))}>Move left</button>
    <button class="item" role="menuitem" onclick={() => updateFolders((list) => moveFolder(list, f.id, 1))}>Move right</button>
    <button
      class="item danger"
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

<HoverCard />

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

  .bar,
  .pop {
    color: var(--primary-text, #050505);
    font-family: inherit;
    font-size: 15px;
    line-height: 1.3333;
  }

  .bar {
    padding: 0 8px 8px 16px;
  }

  .tabs {
    display: flex;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tab {
    display: inline-flex;
    flex: none;
    align-items: center;
    gap: 6px;
    height: 36px;
    max-width: 170px;
    padding: 0 12px;
    border: 0;
    border-radius: 18px;
    background: transparent;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
  }

  .tab:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .tab.selected {
    background: var(--primary-deemphasized-button-background, #ebf5ff);
    color: var(--primary-deemphasized-button-text, #0064d1);
  }

  .tab.drop,
  .add.drop {
    box-shadow: inset 0 0 0 2px var(--accent, #0866ff);
  }

  .label {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .dot {
    flex: none;
    width: 10px;
    height: 10px;
    border-radius: 50%;
    background: var(--folder);
  }

  .count {
    color: var(--accent, #0866ff);
    font-size: 13px;
  }

  .add {
    display: grid;
    flex: none;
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

  .add:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .tab-input {
    flex: none;
    width: 140px;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 18px;
    background: var(--comment-background, #f0f2f5);
    box-shadow: inset 0 0 0 2px var(--accent, #0866ff);
    outline: none;
  }

  .note {
    margin: 6px 4px 0;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
  }

  .note ul {
    margin: 4px 0 0;
    padding-left: 18px;
  }

  .note a {
    color: var(--primary-text, #050505);
  }

  .link {
    padding: 0;
    border: 0;
    background: none;
    color: var(--primary-deemphasized-button-text, #0064d1);
    font-weight: 600;
    cursor: pointer;
  }

  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  /* ---------- collapsed dock: a column of round badges ---------- */

  .collapsed {
    padding: 0 0 8px;
  }

  /* A short rule between the dock's folders and its chats. */
  .collapsed::after {
    content: '';
    display: block;
    width: 32px;
    height: 2px;
    margin: 8px auto 0;
    border-radius: 1px;
    background: var(--divider, #ced0d4);
  }

  .collapsed .tabs {
    flex-direction: column;
    align-items: center;
    gap: 6px;
    overflow: visible;
  }

  .collapsed .tab {
    position: relative;
    width: 48px;
    height: 48px;
    padding: 0;
    justify-content: center;
    border-radius: 50%;
    background: transparent;
  }

  .badge {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: var(--folder);
    color: #fff;
    font-size: 17px;
    font-weight: 600;
  }

  .all-badge {
    background: var(--secondary-button-background, #e4e6eb);
    color: var(--primary-icon, #050505);
  }

  .collapsed .tab.selected .badge {
    box-shadow:
      0 0 0 2px var(--messenger-card-background, #fff),
      0 0 0 4px var(--accent, #0866ff);
  }

  .collapsed .count {
    position: absolute;
    top: 2px;
    right: 0;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    border-radius: 9px;
    background: var(--accent, #0866ff);
    box-shadow: 0 0 0 2px var(--messenger-card-background, #fff);
    color: #fff;
    font-size: 11px;
    line-height: 18px;
  }

  /* ---------- popovers, laid out like Messenger's context menus ---------- */

  .pop {
    position: fixed;
    inset: auto;
    width: 260px;
    max-height: min(440px, 80vh);
    margin: 0;
    padding: 8px;
    overflow-y: auto;
    border: 0;
    border-radius: 8px;
    background: var(--card-background, #fff);
    box-shadow:
      0 12px 28px 0 var(--shadow-2, rgb(0 0 0 / 0.2)),
      0 2px 4px 0 var(--shadow-1, rgb(0 0 0 / 0.1)),
      inset 0 0 0 1px var(--shadow-inset, rgb(255 255 255 / 0.5));
  }

  .pop-title {
    padding: 4px 8px 8px;
    overflow: hidden;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .item {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 44px;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    font-weight: 500;
    text-align: start;
    cursor: pointer;
  }

  .item:hover,
  .item:focus-visible {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
    outline: none;
  }

  .item.danger {
    color: var(--negative, #e41e3f);
  }

  .item-badge {
    display: grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    border-radius: 50%;
    color: #fff;
    font-size: 14px;
    font-weight: 600;
  }

  .grow {
    flex: 1;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .check {
    color: var(--accent, #0866ff);
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    padding: 0 8px 8px;
  }

  .swatch {
    width: 22px;
    height: 22px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
  }

  .swatch.picked {
    box-shadow:
      0 0 0 2px var(--card-background, #fff),
      0 0 0 4px var(--primary-text, #050505);
  }

  .pop-new.solo {
    margin-top: 0;
    padding-top: 0;
    border-top: 0;
  }

  .pop-hint {
    margin: 8px 8px 2px;
    color: var(--secondary-text, #65676b);
    font-size: 12px;
  }

  .pop-new {
    display: flex;
    gap: 8px;
    margin-top: 4px;
    padding: 8px 0 0;
    border-top: 1px solid var(--divider, #ced0d4);
  }

  .field {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 18px;
    background: var(--comment-background, #f0f2f5);
    outline: none;
  }

  .field:focus-visible {
    box-shadow: 0 0 0 2px var(--accent, #0866ff);
  }

  .field::placeholder {
    color: var(--placeholder-text, #65676b);
  }

  .btn {
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    font-weight: 600;
    cursor: pointer;
  }

  .btn.primary {
    background: var(--primary-button-background, #0866ff);
    color: var(--primary-button-text, #fff);
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }
</style>
