<!--
  The ChatDock menu. Opens under ChatDock's button in the "Chats" header (or
  from the browser toolbar icon) and holds every setting, the folder manager
  and backup. Laid out and colored like Messenger's own settings menu.
-->
<script lang="ts">
  import {
    deleteFolder,
    moveFolder,
    parseFolders,
    recolorFolder,
    removeThread,
    renameFolder,
    MAX_FOLDER_NAME,
    type Folder,
  } from '@/lib/folders';
  import { DOCK_WIDTH_MAX, DOCK_WIDTH_MIN, foldersItem, threadNamesItem, updateFolders, updateSettings, type Settings } from '@/lib/storage';
  import { initials, PALETTE } from '@/lib/text';
  import { createFolderWith, hidePopover, nameOf, placePopover } from './actions';
  import { ui } from './state.svelte';
  import Switch from './Switch.svelte';

  let el = $state<HTMLElement>();
  let fileInput = $state<HTMLInputElement>();
  let openFolder = $state<string | null>(null);
  let editing = $state<string | null>(null);
  let editDraft = $state('');
  let newName = $state('');
  let notice = $state('');

  const s = $derived(ui.settings);

  $effect(() => {
    const menu = ui.menu;
    if (menu && el) placePopover(el, menu.x, menu.y);
    else hidePopover(el);
  });

  // Keep the menu inside the window when its content grows (folder opened, notice shown).
  $effect(() => {
    if (!el) return;
    const observer = new ResizeObserver(() => {
      if (ui.menu && el) placePopover(el, ui.menu.x, ui.menu.y);
    });
    observer.observe(el);
    return () => observer.disconnect();
  });

  export function close() {
    ui.menu?.anchor.removeAttribute('aria-expanded');
    ui.menu = null;
    editing = null;
  }

  export function contains(target: EventTarget) {
    return !!el && (target === el || el.contains(target as Node));
  }

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    void updateSettings({ [key]: value });
  }

  function flash(text: string) {
    notice = text;
    setTimeout(() => (notice = ''), 4000);
  }

  async function addFolder(e: SubmitEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await createFolderWith(newName);
    newName = '';
  }

  async function saveRename(id: string) {
    if (editing === id && editDraft.trim()) await updateFolders((f) => renameFolder(f, id, editDraft));
    editing = null;
  }

  async function remove(folder: Folder) {
    if (confirm(`Delete the folder “${folder.name}”? The chats stay in Messenger.`)) {
      await updateFolders((f) => deleteFolder(f, folder.id));
    }
  }

  function exportBackup() {
    const data = {
      app: 'chatdock-for-messenger',
      version: 1,
      exportedAt: new Date().toISOString(),
      settings: $state.snapshot(ui.settings),
      folders: $state.snapshot(ui.folders),
      threadNames: $state.snapshot(ui.threadNames),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatdock-folders-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importBackup(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const imported = parseFolders(Array.isArray(data) ? data : data?.folders);
      if (!confirm(`Replace your ${ui.folders.length} folder(s) with the ${imported.length} in this file?`)) return;
      await foldersItem.setValue(imported);
      if (data && typeof data.threadNames === 'object' && data.threadNames) {
        const clean = Object.fromEntries(
          Object.entries(data.threadNames as Record<string, unknown>).filter(
            ([k, v]) => /^[\w-]+$/.test(k) && typeof v === 'string',
          ),
        ) as Record<string, string>;
        await threadNamesItem.setValue({ ...ui.threadNames, ...clean });
      }
      flash(`Imported ${imported.length} folder${imported.length === 1 ? '' : 's'}.`);
    } catch (err) {
      flash(`Couldn't import that file. ${(err as Error).message}`);
    }
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

<div class="menu" popover="manual" bind:this={el} role="dialog" aria-label="ChatDock">
  {#if ui.menu}
    <h2>ChatDock</h2>

    <Switch label="Collapse chat list" hint="Only chat photos stay · Alt+Shift+C" checked={s.collapsed} onchange={(v) => set('collapsed', v)}>
      {#snippet icon()}
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 15.5 3zM3.5 5.5a1 1 0 0 1 1-1H7v11H4.5a1 1 0 0 1-1-1zm5 10v-11h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1z" /></svg>
      {/snippet}
    </Switch>

    <label class="row slider">
      <span class="icon-circle" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2.22 9.47a.75.75 0 0 0 0 1.06l2.5 2.5a.75.75 0 1 0 1.06-1.06L4.56 10.75h10.88l-1.22 1.22a.75.75 0 1 0 1.06 1.06l2.5-2.5a.75.75 0 0 0 0-1.06l-2.5-2.5a.75.75 0 1 0-1.06 1.06l1.22 1.22H4.56l1.22-1.22a.75.75 0 0 0-1.06-1.06z" /></svg>
      </span>
      <span class="text">
        <span class="label">Collapsed width</span>
        <input
          type="range"
          min={DOCK_WIDTH_MIN}
          max={DOCK_WIDTH_MAX}
          step="4"
          value={s.dockWidth}
          oninput={(e) => set('dockWidth', Number(e.currentTarget.value))}
        />
      </span>
      <span class="value">{s.dockWidth} px</span>
    </label>

    <div class="divider"></div>

    <Switch label="Hide chat photos" hint="Show initials instead · Alt+Shift+P" checked={s.privacy} onchange={(v) => set('privacy', v)}>
      {#snippet icon()}
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2.22 2.22a.75.75 0 0 1 1.06 0l14.5 14.5a.75.75 0 1 1-1.06 1.06l-2.4-2.4A8.6 8.6 0 0 1 10 16.5c-4.1 0-7.06-2.8-8.33-5.6a2.1 2.1 0 0 1 0-1.8 10 10 0 0 1 2.85-3.7L2.22 3.28a.75.75 0 0 1 0-1.06m3.37 4.43a8.5 8.5 0 0 0-2.55 3.08.6.6 0 0 0 0 .54C4.1 12.6 6.6 15 10 15a7 7 0 0 0 3.25-.79l-1.6-1.6A3 3 0 0 1 7.4 8.35zM10 3.5c4.1 0 7.06 2.8 8.33 5.6a2.1 2.1 0 0 1 0 1.8 10 10 0 0 1-1.7 2.47l-1.06-1.06a8.4 8.4 0 0 0 1.39-2.04.6.6 0 0 0 0-.54C15.9 7.4 13.4 5 10 5q-.9 0-1.73.2L7.06 3.98A8.7 8.7 0 0 1 10 3.5" /></svg>
      {/snippet}
    </Switch>
    <Switch label="Blur chat names" hint="Hover a chat to read it" checked={s.blurNames} onchange={(v) => set('blurNames', v)}>
      {#snippet icon()}
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M10 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M8 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-3.5 9.25C4.5 12.9 6.95 11 10 11s5.5 1.9 5.5 4.25a.75.75 0 0 1-1.5 0c0-1.3-1.6-2.75-4-2.75s-4 1.45-4 2.75a.75.75 0 0 1-1.5 0" /></svg>
      {/snippet}
    </Switch>
    <Switch label="Blur message previews" hint="Hover a chat to read it" checked={s.blurPreviews} onchange={(v) => set('blurPreviews', v)}>
      {#snippet icon()}
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M10 2.5c-4.4 0-8 3.2-8 7.25 0 2.2 1.07 4.17 2.75 5.5v2.5a.75.75 0 0 0 1.16.63l2.7-1.8q.68.12 1.39.12c4.4 0 8-3.2 8-7.25S14.4 2.5 10 2.5M3.5 9.75C3.5 6.65 6.33 4 10 4s6.5 2.65 6.5 5.75S13.67 15.5 10 15.5q-.75 0-1.44-.15a.75.75 0 0 0-.57.1l-1.74 1.16V14.9a.75.75 0 0 0-.32-.62A5.6 5.6 0 0 1 3.5 9.75M6.75 8.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5zm0 2.5a.75.75 0 0 0 0 1.5h4a.75.75 0 0 0 0-1.5z" /></svg>
      {/snippet}
    </Switch>

    <div class="divider"></div>

    <Switch label="Folder bar" hint="Folders above your chats" checked={s.showFolders} onchange={(v) => set('showFolders', v)}>
      {#snippet icon()}
        <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h3.38a1.5 1.5 0 0 1 1.06.44L10.5 5h5A2.5 2.5 0 0 1 18 7.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 14.5zm2.5-1a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-5.31a.75.75 0 0 1-.53-.22L7.88 4.5z" /></svg>
      {/snippet}
    </Switch>

    <div class="section-head">
      <h3>Folders</h3>
      <span class="hint">Right-click a folder above your chats for quick options</span>
    </div>

    {#each ui.folders as folder, i (folder.id)}
      <div class="folder" class:open={openFolder === folder.id}>
        <button class="row folder-row" aria-expanded={openFolder === folder.id} onclick={() => (openFolder = openFolder === folder.id ? null : folder.id)}>
          <span class="folder-avatar" style:background={folder.color} aria-hidden="true">{initials(folder.name, 1)}</span>
          <span class="text">
            <span class="label">{folder.name}</span>
            <span class="hint">{folder.threadIds.length} {folder.threadIds.length === 1 ? 'chat' : 'chats'}</span>
          </span>
          <svg class="chevron" viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M5.47 7.47a.75.75 0 0 1 1.06 0L10 10.94l3.47-3.47a.75.75 0 1 1 1.06 1.06l-4 4a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 0 1 0-1.06" /></svg>
        </button>

        {#if openFolder === folder.id}
          <div class="details">
            {#if editing === folder.id}
              <input
                class="field"
                maxlength={MAX_FOLDER_NAME}
                bind:value={editDraft}
                use:focusOnMount
                onkeydown={(e) => {
                  if (e.key === 'Enter') saveRename(folder.id);
                  if (e.key === 'Escape') editing = null;
                }}
                onblur={() => saveRename(folder.id)}
                aria-label="Folder name"
              />
            {/if}
            <div class="swatches" role="group" aria-label="Folder color">
              {#each PALETTE as color (color)}
                <button
                  class="swatch"
                  class:picked={folder.color === color}
                  style:background={color}
                  aria-label={`Color ${color}`}
                  aria-pressed={folder.color === color}
                  onclick={() => updateFolders((f) => recolorFolder(f, folder.id, color))}
                ></button>
              {/each}
            </div>
            <div class="buttons">
              <button
                class="btn"
                onclick={() => {
                  editDraft = folder.name;
                  editing = folder.id;
                }}>Rename</button
              >
              <button class="btn" disabled={i === 0} onclick={() => updateFolders((f) => moveFolder(f, folder.id, -1))}>Move up</button>
              <button class="btn" disabled={i === ui.folders.length - 1} onclick={() => updateFolders((f) => moveFolder(f, folder.id, 1))}>Move down</button>
              <button class="btn danger" onclick={() => remove(folder)}>Delete</button>
            </div>
            {#if folder.threadIds.length}
              <ul class="chats">
                {#each folder.threadIds as threadId (threadId)}
                  <li>
                    <a href={`https://www.messenger.com/t/${threadId}/`}>{nameOf(threadId)}</a>
                    <button
                      class="remove"
                      title="Remove from folder"
                      aria-label={`Remove ${nameOf(threadId)} from ${folder.name}`}
                      onclick={() => updateFolders((f) => removeThread(f, folder.id, threadId))}
                    >
                      <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M5.47 5.47a.75.75 0 0 1 1.06 0L10 8.94l3.47-3.47a.75.75 0 1 1 1.06 1.06L11.06 10l3.47 3.47a.75.75 0 1 1-1.06 1.06L10 11.06l-3.47 3.47a.75.75 0 0 1-1.06-1.06L8.94 10 5.47 6.53a.75.75 0 0 1 0-1.06" /></svg>
                    </button>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="empty">Hover a chat and press its folder button to add it here.</p>
            {/if}
          </div>
        {/if}
      </div>
    {:else}
      <p class="empty">No folders yet. Name one below, or hover a chat and press its folder button.</p>
    {/each}

    <form class="new" onsubmit={addFolder}>
      <input class="field" placeholder="New folder name" maxlength={MAX_FOLDER_NAME} bind:value={newName} aria-label="New folder name" />
      <button class="btn primary" type="submit" disabled={!newName.trim()}>Create</button>
    </form>

    <div class="divider"></div>

    <div class="buttons backup">
      <button class="btn" onclick={exportBackup}>Export folders</button>
      <button class="btn" onclick={() => fileInput?.click()}>Import folders</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={importBackup} />
    </div>
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  {/if}
</div>

<style>
  .menu {
    position: fixed;
    inset: auto;
    width: 360px;
    max-height: calc(100vh - 32px);
    margin: 0;
    padding: 8px;
    overflow-y: auto;
    border: 0;
    border-radius: 8px;
    background: var(--card-background, #fff);
    color: var(--primary-text, #050505);
    box-shadow:
      0 12px 28px 0 var(--shadow-2, rgb(0 0 0 / 0.2)),
      0 2px 4px 0 var(--shadow-1, rgb(0 0 0 / 0.1)),
      inset 0 0 0 1px var(--shadow-inset, rgb(255 255 255 / 0.5));
    font-family: inherit;
    font-size: 15px;
    line-height: 1.3333;
    scrollbar-width: thin;
  }

  * {
    box-sizing: border-box;
  }

  button,
  input {
    font: inherit;
    color: inherit;
  }

  h2 {
    margin: 4px 8px 8px;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.2;
  }

  h3 {
    margin: 0;
    font-size: 17px;
    font-weight: 600;
  }

  .divider {
    height: 1px;
    margin: 8px;
    background: var(--divider, #ced0d4);
  }

  .row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 52px;
    padding: 6px 8px;
    border: 0;
    border-radius: 6px;
    background: none;
    text-align: start;
    cursor: pointer;
  }

  .row:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .slider {
    cursor: default;
  }

  .slider input {
    width: 100%;
    margin: 4px 0 0;
    accent-color: var(--primary-button-background, #0866ff);
  }

  .value {
    width: 48px;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
    text-align: end;
  }

  .icon-circle,
  .folder-avatar {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
  }

  .icon-circle {
    background: var(--secondary-button-background, #e4e6eb);
    color: var(--primary-icon, #050505);
  }

  .folder-avatar {
    color: #fff;
    font-size: 15px;
    font-weight: 600;
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .label {
    overflow: hidden;
    font-size: 15px;
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    color: var(--secondary-text, #65676b);
    font-size: 13px;
  }

  .section-head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 4px 8px 8px;
  }

  .chevron {
    flex: none;
    color: var(--secondary-icon, #65676b);
    transition: transform 0.15s;
  }

  .folder.open .chevron {
    transform: rotate(180deg);
  }

  .details {
    display: flex;
    flex-direction: column;
    gap: 10px;
    padding: 4px 8px 12px 56px;
  }

  .swatches {
    display: flex;
    gap: 8px;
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

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn {
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    background: var(--secondary-button-background, #e4e6eb);
    color: var(--secondary-button-text, #050505);
    font-size: 15px;
    font-weight: 600;
    cursor: pointer;
  }

  .details .btn {
    height: 32px;
    font-size: 13px;
  }

  .btn:hover:not(:disabled) {
    background-image: linear-gradient(var(--hover-overlay, rgb(0 0 0 / 0.05)), var(--hover-overlay, rgb(0 0 0 / 0.05)));
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .btn.primary {
    background: var(--primary-button-background, #0866ff);
    color: var(--primary-button-text, #fff);
  }

  .btn.danger {
    color: var(--negative, #e41e3f);
  }

  .backup {
    padding: 0 8px 4px;
  }

  .backup .btn {
    flex: 1;
  }

  .chats {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .chats li {
    display: flex;
    align-items: center;
    gap: 8px;
    min-height: 32px;
  }

  .chats a {
    flex: 1;
    overflow: hidden;
    color: var(--primary-text, #050505);
    font-size: 15px;
    text-decoration: none;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .chats a:hover {
    text-decoration: underline;
  }

  .remove {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--secondary-icon, #65676b);
    cursor: pointer;
  }

  .remove:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .empty,
  .notice {
    margin: 0;
    padding: 0 8px 8px;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
  }

  .details .empty {
    padding: 0;
  }

  .new {
    display: flex;
    gap: 8px;
    padding: 4px 8px;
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
</style>
