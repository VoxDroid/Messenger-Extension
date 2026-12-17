<!--
  Folder tabs above Messenger's chat list, styled like Messenger's own filter
  tabs. In the collapsed dock they become a column of round folder badges.
  Also renders the open folder's list (FolderList) and the popovers: the
  folder menu for one chat (right-click a chat), the options for one folder
  (right-click a tab) and the hover card. Popovers sit in the top layer, so
  Messenger's scroll containers never clip them.

  The selected tab is marked by one pill that slides between tabs.
-->
<script lang="ts">
  const ignore = () => {};
  import { tick, untrack } from 'svelte';
  import { flip } from 'svelte/animate';
  import { scale } from 'svelte/transition';
  import { ms, spring } from '@/lib/motion';
  import { deleteFolder, moveFolder, recolorFolder, renameFolder, MAX_FOLDER_NAME, type Folder } from '@/lib/folders';
  import { activeFolderItem, pruneThreadNames, updateFolders, updateSettings } from '@/lib/storage';
  import { HEX_COLOR, initials, PALETTE, paletteLabel, threadIdFromHref } from '@/lib/text';
  import { addToFolder, createFolderWith, hidePopover, nameOf, placePopover, toggleInFolder } from './actions';
  import FolderList from './FolderList.svelte';
  import HoverCard from './HoverCard.svelte';
  import { hoverLeave } from './hover';
  import { ui } from './state.svelte';

  const collapsed = $derived(ui.settings.collapsed);
  const active = $derived(ui.folders.find((f) => f.id === ui.activeFolder) ?? null);

  const safeColor = (color: string) => (HEX_COLOR.test(color) ? color : PALETTE[0]);

  const unreadIn = $derived.by(() => {
    // Every chat seen this session, so chats Messenger has scrolled out of its list still count.
    const unread = new Set(Object.values(ui.seen).filter((r) => r.unread).map((r) => r.threadId));
    const counts: Record<string, number> = Object.create(null);
    for (const f of ui.folders) counts[f.id] = f.threadIds.filter((t) => unread.has(t)).length;
    return counts;
  });

  let creating = $state(false);
  let draft = $state('');
  let createFor: string | null = null;
  let editingId = $state<string | null>(null);
  let editDraft = $state('');
  let dropTarget = $state<string | null>(null);
  let folderMenu = $state<{ id: string; x: number; y: number } | null>(null);
  let confirmingDeleteId = $state<string | null>(null);
  let pickerDraft = $state('');
  let submittingPicker = $state(false);
  let menuTriggerEl: HTMLElement | null = null;

  let pickerEl = $state<HTMLElement>();
  let folderMenuEl = $state<HTMLElement>();
  let tabsEl = $state<HTMLElement>();

  // Popovers keep showing their last content while they fade out.
  let pickerThread = $state<string | null>(null);
  let menuId = $state<string | null>(null);
  $effect.pre(() => {
    if (ui.picker) pickerThread = ui.picker.threadId;
    if (folderMenu) menuId = folderMenu.id;
  });

  const menuFolder = $derived(menuId ? ui.folders.find((f) => f.id === menuId) : undefined);

  // Reset inline editing and open popovers when their containers are hidden or removed.
  $effect(() => {
    if (collapsed) {
      creating = false;
      createFor = null;
      editingId = null;
    }
  });

  $effect(() => {
    if (!ui.settings.showFolders) {
      if (ui.picker) ui.picker = null;
      if (folderMenu) closeFolderMenu(false);
    }
  });

  $effect(() => {
    if (folderMenu && !ui.folders.some((f) => f.id === folderMenu!.id)) {
      closeFolderMenu(false);
    }
  });

  // ---------- the sliding pill under the selected tab ----------

  let pill = $state<{ x: number; y: number; w: number; h: number; moving: boolean } | null>(null);

  function measurePill() {
    const tab = tabsEl?.querySelector<HTMLElement>('.tab.selected');
    if (!tab) {
      pill = null;
      return;
    }
    const next = { x: tab.offsetLeft, y: tab.offsetTop, w: tab.offsetWidth, h: tab.offsetHeight };
    const p = untrack(() => pill);
    if (p && p.x === next.x && p.y === next.y && p.w === next.w && p.h === next.h) return;
    // The first placement and layout switches (dock and bar) jump; selecting another tab slides.
    pill = { ...next, moving: !!p && p.h === next.h };
  }

  $effect(() => {
    // Re-measure when the selection, the tabs or the layout change.
    void [ui.activeFolder, ui.folders, collapsed, editingId, creating, unreadIn];
    if (!tabsEl) return;
    measurePill();
    const observer = new ResizeObserver(measurePill);
    observer.observe(tabsEl);
    for (const tab of Array.from(tabsEl.children)) observer.observe(tab);
    return () => observer.disconnect();
  });

  function tabIn(node: Element) {
    return scale(node, { start: 0.6, duration: ms(420), easing: spring, opacity: 0 });
  }

  function select(id: string | null) {
    hoverLeave();
    void activeFolderItem.setValue(ui.activeFolder === id ? null : id).catch(ignore);
  }

  function onTablistKeydown(e: KeyboardEvent) {
    const target = e.target as HTMLElement | null;
    if (!target || !target.matches('[role="tab"]') || !tabsEl) return;
    const tabs = Array.from(tabsEl.querySelectorAll<HTMLElement>('[role="tab"]'));
    const idx = tabs.indexOf(target);
    if (idx < 0 || !tabs.length) return;
    const prevKey = collapsed ? 'ArrowUp' : 'ArrowLeft';
    const nextKey = collapsed ? 'ArrowDown' : 'ArrowRight';
    let nextIdx = -1;
    if (e.key === nextKey) nextIdx = (idx + 1) % tabs.length;
    else if (e.key === prevKey) nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx >= 0) {
      e.preventDefault();
      tabs[nextIdx]?.focus();
    }
  }

  async function startCreate(forThread: string | null = null) {
    try {
      if (collapsed) await updateSettings({ collapsed: false });
      createFor = forThread;
      draft = '';
      creating = true;
    } catch {
      // Ignore storage failure during extension reload.
    }
  }

  async function submitCreate() {
    if (!creating) return;
    const name = draft;
    const target = createFor;
    creating = false;
    createFor = null;
    if (!name.trim()) return;
    try {
      await createFolderWith(name, target);
      draft = '';
    } catch {
      // Leave state unchanged on storage failure.
    }
  }

  async function submitRename() {
    const id = editingId;
    const name = editDraft;
    editingId = null;
    if (!id || !name.trim()) return;
    try {
      await updateFolders((f) => renameFolder(f, id, name));
    } catch {
      // Ignore storage failure.
    }
  }

  async function startRename(folder: Folder) {
    // Hide the popover first: hiding it later would pull focus away from the name field.
    closeFolderMenu(false);
    try {
      if (collapsed) await updateSettings({ collapsed: false });
      editDraft = folder.name;
      editingId = folder.id;
    } catch {
      // Ignore storage failure.
    }
  }

  async function confirmRemoveFolder(folder: Folder) {
    closeFolderMenu(false);
    try {
      const next = await updateFolders((list) => deleteFolder(list, folder.id));
      if (ui.activeFolder === folder.id) await activeFolderItem.setValue(null);
      if (next) await pruneThreadNames();
    } catch {
      // Ignore storage failure.
    }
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

  function onDragLeave(e: DragEvent) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node | null)) {
      dropTarget = null;
    }
  }

  async function onDrop(e: DragEvent, target: string) {
    e.preventDefault();
    dropTarget = null;
    const data = e.dataTransfer;
    const threadId = data && threadIdFromHref(data.getData('text/uri-list') || data.getData('text/plain'));
    if (!threadId) return;
    try {
      if (target === 'new') await startCreate(threadId);
      else await addToFolder(target, threadId);
    } catch {
      // Ignore storage failure.
    }
  }

  // ---------- popovers ----------

  function closePicker() {
    ui.picker = null;
  }

  function closeFolderMenu(restoreFocus = true) {
    const trigger = menuTriggerEl;
    menuTriggerEl = null;
    confirmingDeleteId = null;
    hidePopover(folderMenuEl);
    folderMenu = null;
    if (restoreFocus && trigger?.isConnected) {
      trigger.focus({ preventScroll: true });
    }
  }

  $effect(() => {
    const picker = ui.picker;
    // Re-clamp pickerEl when folders are added while the picker is open.
    void ui.folders.length;
    if (picker && pickerEl) {
      const isNew = !pickerEl.matches(':popover-open');
      if (isNew) pickerDraft = '';
      void pickerThread;
      placePopover(pickerEl, picker.x, picker.y);
      if (isNew) {
        pickerEl.querySelector<HTMLElement>('.item, .field')?.focus({ preventScroll: true });
      }
    } else {
      hidePopover(pickerEl);
      document.querySelectorAll('[data-mce-menu-open]').forEach((el) => el.removeAttribute('data-mce-menu-open'));
    }
  });

  $effect(() => {
    if (folderMenu && folderMenuEl) {
      const isNew = !folderMenuEl.matches(':popover-open');
      placePopover(folderMenuEl, folderMenu.x, folderMenu.y);
      if (isNew) {
        folderMenuEl.querySelector<HTMLElement>('.item, .swatch')?.focus({ preventScroll: true });
      }
    } else {
      hidePopover(folderMenuEl);
    }
  });

  function openFolderMenu(e: MouseEvent, folder: Folder) {
    if (e.shiftKey && e.button === 2) return;
    e.preventDefault();
    hoverLeave();
    closePicker();
    confirmingDeleteId = null;
    const trigger = e.currentTarget as HTMLElement;
    menuTriggerEl = trigger;
    let { clientX: x, clientY: y } = e;
    if (!x && !y) {
      const r = trigger.getBoundingClientRect();
      x = r.left + 12;
      y = r.bottom + 4;
    }
    folderMenu = { id: folder.id, x, y };
  }

  // Close popovers on outside clicks and Escape. The listener sits on the page,
  // so clicks inside the shadow root are told apart with composedPath().
  $effect(() => {
    const onDown = (e: PointerEvent) => {
      const path = e.composedPath();
      if (ui.picker && pickerEl && !path.includes(pickerEl)) closePicker();
      if (folderMenu && folderMenuEl && !path.includes(folderMenuEl)) closeFolderMenu(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      const hadOpen = Boolean(ui.picker || folderMenu || ui.hover);
      hoverLeave();
      if (ui.picker) closePicker();
      if (folderMenu) closeFolderMenu(true);
      if (hadOpen) e.stopPropagation();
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
    <div class="bar-row">
      <div
        class="tabs"
        role="tablist"
        tabindex="-1"
        aria-label="Folders"
        aria-orientation={collapsed ? 'vertical' : 'horizontal'}
        bind:this={tabsEl}
        onkeydown={onTablistKeydown}
      >
        {#if pill}
          <span
            class="pill"
            class:moving={pill.moving}
            style:width="{pill.w}px"
            style:height="{pill.h}px"
            style:transform="translate({pill.x}px, {pill.y}px)"
            aria-hidden="true"
          ></span>
        {/if}
        <button
          class="tab all"
          class:selected={!active}
          role="tab"
          aria-selected={!active}
          tabindex={!active ? 0 : -1}
          title="All chats"
          onclick={() => select(null)}
        >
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
          <span class="slot" role="none" animate:flip={{ duration: ms(480), easing: spring }} in:tabIn>
            {#if editingId === folder.id && !collapsed}
              <input
                class="tab-input"
                maxlength={MAX_FOLDER_NAME}
                bind:value={editDraft}
                use:focusOnMount
                onkeydown={(e) => {
                  if (e.isComposing) return;
                  if (e.key === 'Enter') void submitRename();
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    editingId = null;
                  }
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
                tabindex={active?.id === folder.id ? 0 : -1}
                style:--folder={safeColor(folder.color)}
                title={`${folder.name} · ${folder.threadIds.length} ${folder.threadIds.length === 1 ? 'chat' : 'chats'}`}
                onclick={() => select(folder.id)}
                oncontextmenu={(e) => openFolderMenu(e, folder)}
                ondragover={(e) => onDragOver(e, folder.id)}
                ondragleave={onDragLeave}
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
                  <span class="count" transition:scale={{ start: 0.4, duration: ms(380), easing: spring }}>{unreadIn[folder.id]}<span class="sr"> unread</span></span>
                {/if}
              </button>
            {/if}
          </span>
        {/each}
      </div>

      {#if !collapsed}
        <div class="bar-actions">
          {#if creating}
            <input
              class="tab-input"
              placeholder="Folder name"
              maxlength={MAX_FOLDER_NAME}
              bind:value={draft}
              use:focusOnMount
              onkeydown={(e) => {
                if (e.isComposing) return;
                if (e.key === 'Enter') void submitCreate();
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  creating = false;
                  createFor = null;
                }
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
              ondragleave={onDragLeave}
              ondrop={(e) => onDrop(e, 'new')}
            >
              <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M10 3.5a.75.75 0 0 1 .75.75v5h5a.75.75 0 0 1 0 1.5h-5v5a.75.75 0 0 1-1.5 0v-5h-5a.75.75 0 0 1 0-1.5h5v-5A.75.75 0 0 1 10 3.5" /></svg>
            </button>
          {/if}
        </div>
      {/if}
    </div>
  </div>
  <FolderList />
{/if}

<!-- Folder menu for one chat, opened by right-clicking it. -->
<div class="pop" popover="manual" bind:this={pickerEl} role="dialog" aria-label="Folders for this chat">
  {#if pickerThread}
    {@const threadId = pickerThread}
    <div class="pop-title">Folders for {nameOf(threadId)}</div>
    {#each ui.folders as folder (folder.id)}
      {@const inFolder = folder.threadIds.includes(threadId)}
      <button
        class="item"
        aria-pressed={inFolder}
        onclick={() => void toggleInFolder(folder.id, threadId).catch(ignore)}
      >
        <span class="item-badge" style:background-color={safeColor(folder.color)} aria-hidden="true">{initials(folder.name, 1)}</span>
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
        if (submittingPicker) return;
        const name = pickerDraft.trim();
        if (!name) return;
        submittingPicker = true;
        try {
          await createFolderWith(name, threadId);
          pickerDraft = '';
          await tick();
          if (ui.picker && pickerEl) placePopover(pickerEl, ui.picker.x, ui.picker.y);
        } catch {
          // Keep draft so the user can retry.
        } finally {
          submittingPicker = false;
        }
      }}
    >
      <input class="field" placeholder="New folder" maxlength={MAX_FOLDER_NAME} bind:value={pickerDraft} aria-label="New folder name" />
      <button class="btn primary" type="submit" disabled={!pickerDraft.trim() || submittingPicker}>Add</button>
    </form>
    <p class="pop-hint">Shift + right-click for the browser menu</p>
  {/if}
</div>

<!-- Options for one folder, opened by right-clicking its tab. -->
<div class="pop" popover="manual" bind:this={folderMenuEl} role="dialog" aria-label="Folder options">
  {#if menuFolder}
    {@const f = menuFolder}
    <div class="pop-title">{f.name}</div>
    <div class="swatches" role="group" aria-label="Folder color">
      {#each PALETTE as color (color)}
        {@const picked = f.color.toLowerCase() === color.toLowerCase()}
        <button
          class="swatch"
          class:picked
          style:background-color={color}
          aria-label={`Color ${paletteLabel(color)}`}
          aria-pressed={picked}
          onclick={() => void updateFolders((list) => recolorFolder(list, f.id, color)).catch(ignore)}
        ></button>
      {/each}
    </div>
    <button class="item" onclick={() => startRename(f)}>Rename</button>
    <button class="item" onclick={() => void updateFolders((list) => moveFolder(list, f.id, -1)).catch(ignore)}>Move left</button>
    <button class="item" onclick={() => void updateFolders((list) => moveFolder(list, f.id, 1)).catch(ignore)}>Move right</button>
    {#if confirmingDeleteId === f.id}
      <div class="confirm-row">
        <span class="confirm-text">Delete “{f.name}”? Chats stay in Messenger.</span>
        <div class="confirm-actions">
          <button class="btn danger-solid" onclick={() => confirmRemoveFolder(f)}>Delete</button>
          <button class="btn secondary" onclick={() => (confirmingDeleteId = null)}>Cancel</button>
        </div>
      </div>
    {:else}
      <button class="item danger" onclick={() => (confirmingDeleteId = f.id)}>Delete folder</button>
    {/if}
  {/if}
</div>

<HoverCard />

<style>
  :host {
    position: relative;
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

  .bar-row {
    display: flex;
    align-items: center;
    gap: 4px;
    overflow-x: auto;
    scrollbar-width: none;
  }

  .tabs {
    position: relative;
    display: flex;
    flex: 0 1 auto;
    gap: 4px;
  }

  .bar-actions {
    display: flex;
    flex: none;
    align-items: center;
  }

  /* Folder tabs sit in slots so they can slide when the order changes. */
  .slot {
    display: flex;
    flex: none;
  }

  .pill {
    position: absolute;
    top: 0;
    left: 0;
    border-radius: 18px;
    background: var(--primary-deemphasized-button-background, #ebf5ff);
    pointer-events: none;
  }

  .pill.moving {
    transition:
      transform 0.55s var(--mce-spring),
      width 0.55s var(--mce-spring);
  }

  .tab,
  .add {
    position: relative;
    transition:
      background-color 0.2s var(--mce-smooth),
      color 0.25s var(--mce-smooth),
      transform 0.4s var(--mce-spring);
  }

  .tab:active,
  .add:active {
    transform: scale(0.94);
    transition-duration: 0.12s;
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
    color: var(--primary-deemphasized-button-text, #0064d1);
  }

  .tab.selected:hover {
    background: transparent;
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
    outline: 2px solid transparent;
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

  .collapsed .bar-row {
    flex-direction: column;
    overflow: visible;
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

  /* In the dock the pill is a ring that slides from badge to badge. */
  .collapsed .pill {
    border-radius: 50%;
    background: transparent;
    box-shadow: inset 0 0 0 2px var(--accent, #0866ff);
  }

  .collapsed .pill.moving {
    transition: transform 0.55s var(--mce-spring);
  }

  .collapsed .slot {
    justify-content: center;
  }

  .collapsed .count {
    position: absolute;
    top: 2px;
    inset-inline-end: 0;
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

  /*
   * Grows from where it was opened and fades, on a spring; fades out on close.
   * Once open, moving it glides (--mce-glide is set by placePopover).
   */
  .pop {
    opacity: 0;
    transform: scale(0.96);
    transition:
      opacity 0.16s var(--mce-smooth),
      transform 0.16s var(--mce-smooth),
      top var(--mce-glide, 0s) var(--mce-spring),
      left var(--mce-glide, 0s) var(--mce-spring),
      display 0.16s allow-discrete,
      overlay 0.16s allow-discrete;
  }

  .pop:popover-open {
    opacity: 1;
    transform: none;
    transition:
      opacity 0.22s var(--mce-smooth),
      transform 0.42s var(--mce-spring),
      top var(--mce-glide, 0s) var(--mce-spring),
      left var(--mce-glide, 0s) var(--mce-spring),
      display 0.42s allow-discrete,
      overlay 0.42s allow-discrete;
  }

  @starting-style {
    .pop:popover-open {
      opacity: 0;
      transform: scale(0.96);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .pop,
    .pop:popover-open {
      transform: none;
      transition: opacity 0.12s linear, display 0.12s allow-discrete, overlay 0.12s allow-discrete;
    }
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
    transition: background-color 0.15s var(--mce-smooth);
  }

  .item:hover,
  .item:focus-visible {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
    outline: 2px solid transparent;
  }

  .check {
    animation: check-in 0.42s var(--mce-spring);
  }

  @keyframes check-in {
    from {
      opacity: 0;
      transform: scale(0.4);
    }
  }

  .item.danger {
    color: var(--negative, #c41432);
  }

  .confirm-row {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 4px;
    padding: 8px;
    border-radius: 6px;
    background: var(--comment-background, #f0f2f5);
  }

  .confirm-text {
    font-size: 13px;
    color: var(--primary-text, #050505);
  }

  .confirm-actions {
    display: flex;
    gap: 8px;
  }

  .btn.danger-solid {
    background: var(--negative, #c41432);
    color: #fff;
  }

  .btn.secondary {
    background: var(--secondary-button-background, #e4e6eb);
    color: var(--secondary-button-text, #050505);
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
    outline: 2px solid transparent;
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

  @media (prefers-reduced-motion: reduce) {
    .pill.moving,
    .collapsed .pill.moving,
    .tab,
    .add,
    .item,
    .check {
      transition: none;
      animation: none;
    }
  }
</style>
