<!--
  The extension's settings page. Quick switches live on messenger.com itself
  (the buttons in the "Chats" header and the folder bar); everything else is
  here: privacy options, the initials style, folder management and backup.
-->
<script lang="ts">
  import { flip } from 'svelte/animate';
  import { slide } from 'svelte/transition';
  import Switch from '@/components/Switch.svelte';
  import { ms, spring } from '@/lib/motion';
  import {
    createFolder,
    deleteFolder,
    moveFolder,
    normalizeFolders,
    parseFolders,
    recolorFolder,
    removeThread,
    renameFolder,
    sanitizeThreadNames,
    MAX_FOLDER_NAME,
    type Folder,
  } from '@/lib/folders';
  import {
    activeFolderItem,
    DEFAULT_SETTINGS,
    DOCK_WIDTH_MAX,
    DOCK_WIDTH_MIN,
    foldersItem,
    getFolders,
    getSettings,
    importFoldersAndNames,
    normalizeSettings,
    pruneThreadNames,
    settingsItem,
    threadNamesItem,
    updateFolders,
    updateSettings,
    type InitialsStyle,
    type Settings,
  } from '@/lib/storage';
  import { HEX_COLOR, initials, PALETTE, paletteLabel, textOn } from '@/lib/text';

  const MAX_BACKUP_BYTES = 1_000_000;
  const REPO_URL = 'https://github.com/VoxDroid/Messenger-Extension';
  const DEVELOPER_URL = 'https://github.com/VoxDroid';
  const version = (() => {
    try {
      return browser.runtime?.getManifest?.()?.version ?? '';
    } catch {
      return '';
    }
  })();

  let settings = $state<Settings>({ ...DEFAULT_SETTINGS });
  let draftDockWidth = $state(DEFAULT_SETTINGS.dockWidth);
  let draftInitialsColor = $state(DEFAULT_SETTINGS.initialsColor);
  let folders = $state<Folder[]>([]);
  let threadNames = $state<Record<string, string>>({});
  let shortcuts = $state<{ name: string; description: string; shortcut: string }[]>([]);

  let openFolder = $state<string | null>(null);
  let editing = $state<string | null>(null);
  let editDraft = $state('');
  let editInputEl = $state<HTMLInputElement>();
  let confirmingDeleteId = $state<string | null>(null);
  let pendingImport = $state<{ folders: Folder[]; threadNames: unknown } | null>(null);
  let newName = $state('');
  let addingFolder = $state(false);
  let notice = $state('');
  let noticeTimer: ReturnType<typeof setTimeout> | undefined;
  let fileInput = $state<HTMLInputElement>();

  const collapseShortcut = $derived(shortcuts.find((s) => s.name === 'toggle-collapse')?.shortcut);
  const privacyShortcut = $derived(shortcuts.find((s) => s.name === 'toggle-privacy')?.shortcut);
  const collapseHint = $derived(
    collapseShortcut && collapseShortcut !== 'Not set'
      ? `Only chat photos stay · ${collapseShortcut}`
      : 'Only chat photos stay',
  );
  const privacyHint = $derived(
    privacyShortcut && privacyShortcut !== 'Not set'
      ? `Show initials instead · ${privacyShortcut}`
      : 'Show initials instead',
  );

  function syncSettings(next: Settings) {
    settings = next;
    draftDockWidth = next.dockWidth;
    draftInitialsColor = next.initialsColor;
  }

  $effect(() => {
    let active = true;
    let settingsWatched = false;
    let foldersWatched = false;
    let namesWatched = false;

    const unwatch = [
      settingsItem.watch((v) => {
        settingsWatched = true;
        syncSettings(normalizeSettings(v));
      }),
      foldersItem.watch((v) => {
        foldersWatched = true;
        folders = normalizeFolders(v);
      }),
      threadNamesItem.watch((v) => {
        namesWatched = true;
        threadNames = sanitizeThreadNames(v);
      }),
    ];

    void (async () => {
      try {
        const [initSettings, initFolders, initNames] = await Promise.all([
          getSettings(),
          getFolders(),
          threadNamesItem.getValue(),
        ]);
        if (!active) return;
        if (!settingsWatched) syncSettings(initSettings);
        if (!foldersWatched) folders = initFolders;
        if (!namesWatched) threadNames = sanitizeThreadNames(initNames);
      } catch {
        if (active) flash("Couldn't load saved settings.");
      }

      try {
        const commands = await browser.commands.getAll();
        if (!active) return;
        shortcuts = commands
          .filter((c) => c.description)
          .map((c, idx) => ({
            name: c.name || `cmd-${idx}`,
            description: c.description!,
            shortcut: c.shortcut || 'Not set',
          }));
      } catch {
        // Commands API may be unavailable in restricted contexts; leave shortcuts empty.
      }
    })();

    return () => {
      active = false;
      clearTimeout(noticeTimer);
      unwatch.forEach((stop) => stop());
    };
  });

  async function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    const prev = settings;
    try {
      const next = await updateSettings({ [key]: value });
      syncSettings(next);
    } catch {
      syncSettings(prev);
      flash("Couldn't save that setting.");
    }
  }

  const STYLES: { id: InitialsStyle; label: string }[] = [
    { id: 'glass', label: 'Glass' },
    { id: 'neutral', label: 'Grey' },
    { id: 'accent', label: 'Blue' },
    { id: 'custom', label: 'Custom' },
  ];

  const safeColor = (color: string) => (HEX_COLOR.test(color) ? color : PALETTE[0]);

  const nameOf = (threadId: string) =>
    (Object.hasOwn(threadNames, threadId) && threadNames[threadId]) || `Chat ${threadId.slice(-4)}`;

  function flash(text: string) {
    clearTimeout(noticeTimer);
    notice = text;
    noticeTimer = setTimeout(() => {
      notice = '';
      noticeTimer = undefined;
    }, 5000);
  }

  async function addFolder(e: SubmitEvent) {
    e.preventDefault();
    if (addingFolder) return;
    const name = newName.trim();
    if (!name) return;
    addingFolder = true;
    try {
      await updateFolders((f) => createFolder(f, name));
      newName = '';
    } catch {
      flash("Couldn't create that folder.");
    } finally {
      addingFolder = false;
    }
  }

  async function saveRename(id: string) {
    if (editing !== id) return;
    const name = editDraft;
    editing = null;
    if (!name.trim()) return;
    try {
      await updateFolders((f) => renameFolder(f, id, name));
    } catch {
      flash("Couldn't rename that folder.");
    }
  }

  async function confirmRemove(folder: Folder) {
    confirmingDeleteId = null;
    try {
      await updateFolders((f) => deleteFolder(f, folder.id));
      if ((await activeFolderItem.getValue()) === folder.id) await activeFolderItem.setValue(null);
      await pruneThreadNames();
    } catch {
      flash("Couldn't delete that folder.");
    }
  }

  async function removeChat(folderId: string, threadId: string) {
    try {
      await updateFolders((f) => removeThread(f, folderId, threadId));
      await pruneThreadNames();
    } catch {
      flash("Couldn't remove that chat.");
    }
  }

  async function mutateFolders(change: (list: Folder[]) => Folder[]) {
    try {
      await updateFolders(change);
    } catch {
      flash("Couldn't update folders.");
    }
  }

  function exportBackup() {
    const data = {
      app: 'messenger-extension',
      version: 1,
      exportedAt: new Date().toISOString(),
      folders: $state.snapshot(folders),
      threadNames: $state.snapshot(threadNames),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `messenger-extension-folders-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  async function importBackup(e: Event) {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error('File is too large (max 1 MB).');
      const data = JSON.parse(await file.text());
      const imported = parseFolders(Array.isArray(data) ? data : data?.folders);
      pendingImport = { folders: imported, threadNames: data?.threadNames };
    } catch (err) {
      pendingImport = null;
      flash(`Couldn't import that file. ${(err as Error).message}`);
    }
  }

  async function confirmImport() {
    const queued = pendingImport;
    if (!queued) return;
    pendingImport = null;
    try {
      const { folders: saved } = await importFoldersAndNames(queued.folders, queued.threadNames);
      flash(`Imported ${saved.length} folder${saved.length === 1 ? '' : 's'}.`);
    } catch (err) {
      flash(`Couldn't import that file. ${(err as Error).message}`);
    }
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

{#snippet samplePhoto()}
  <!-- A stand-in profile photo, so the glass style has something to frost. -->
  <svg class="photo" viewBox="0 0 56 56" aria-hidden="true">
    <rect width="56" height="56" fill="#7cb3f2" />
    <circle cx="40" cy="15" r="7" fill="#ffd166" />
    <path d="M0 40 18 26l14 10 10-6 14 10v16H0z" fill="#2f8f5b" />
    <circle cx="24" cy="50" r="14" fill="#c0504d" />
  </svg>
{/snippet}

<main>
  <header>
    <img src="/icon/96.png" width="48" height="48" alt="" />
    <div>
      <h1>Messenger Extension</h1>
      <p class="sub">Settings. The quick controls sit next to “Chats” on messenger.com.</p>
    </div>
    <a class="btn" href="https://www.messenger.com/" target="_blank" rel="noreferrer">Open Messenger</a>
  </header>

  <section>
    <h2>Chat list</h2>
    <div class="card">
      <Switch label="Collapse chat list" hint={collapseHint} checked={settings.collapsed} onchange={(v) => set('collapsed', v)}>
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M4.5 3A2.5 2.5 0 0 0 2 5.5v9A2.5 2.5 0 0 0 4.5 17h11a2.5 2.5 0 0 0 2.5-2.5v-9A2.5 2.5 0 0 0 15.5 3zM3.5 5.5a1 1 0 0 1 1-1H7v11H4.5a1 1 0 0 1-1-1zm5 10v-11h7a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1z" /></svg>
        {/snippet}
      </Switch>

      <div class="row static-row">
        <span class="icon-circle" aria-hidden="true">
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2.22 9.47a.75.75 0 0 0 0 1.06l2.5 2.5a.75.75 0 1 0 1.06-1.06L4.56 10.75h10.88l-1.22 1.22a.75.75 0 1 0 1.06 1.06l2.5-2.5a.75.75 0 0 0 0-1.06l-2.5-2.5a.75.75 0 1 0-1.06 1.06l1.22 1.22H4.56l1.22-1.22a.75.75 0 0 0-1.06-1.06z" /></svg>
        </span>
        <span class="text">
          <span class="label" id="dock-width-label">Collapsed width</span>
          <input
            type="range"
            min={DOCK_WIDTH_MIN}
            max={DOCK_WIDTH_MAX}
            step="4"
            value={draftDockWidth}
            aria-labelledby="dock-width-label"
            aria-valuetext={`${draftDockWidth} pixels`}
            oninput={(e) => (draftDockWidth = Number(e.currentTarget.value))}
            onchange={(e) => set('dockWidth', Number(e.currentTarget.value))}
          />
        </span>
        <span class="value" aria-hidden="true">{draftDockWidth} px</span>
      </div>

      <Switch
        label="Show the last message on hover"
        hint="Rest the pointer on a chat to read its whole last message"
        checked={settings.hoverPreview}
        onchange={(v) => set('hoverPreview', v)}
      >
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M10 2.5c-4.4 0-8 3.2-8 7.25 0 2.2 1.07 4.17 2.75 5.5v2.5a.75.75 0 0 0 1.16.63l2.7-1.8q.68.12 1.39.12c4.4 0 8-3.2 8-7.25S14.4 2.5 10 2.5M3.5 9.75C3.5 6.65 6.33 4 10 4s6.5 2.65 6.5 5.75S13.67 15.5 10 15.5q-.75 0-1.44-.15a.75.75 0 0 0-.57.1l-1.74 1.16V14.9a.75.75 0 0 0-.32-.62A5.6 5.6 0 0 1 3.5 9.75M6.75 8.5a.75.75 0 0 0 0 1.5h6.5a.75.75 0 0 0 0-1.5zm0 2.5a.75.75 0 0 0 0 1.5h4a.75.75 0 0 0 0-1.5z" /></svg>
        {/snippet}
      </Switch>

      <Switch label="Folder bar" hint="Folder tabs above your chats; right-click a chat to file it" checked={settings.showFolders} onchange={(v) => set('showFolders', v)}>
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2 5.5A2.5 2.5 0 0 1 4.5 3h3.38a1.5 1.5 0 0 1 1.06.44L10.5 5h5A2.5 2.5 0 0 1 18 7.5v7a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 2 14.5zm2.5-1a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7a1 1 0 0 0-1-1h-5.31a.75.75 0 0 1-.53-.22L7.88 4.5z" /></svg>
        {/snippet}
      </Switch>
    </div>
  </section>

  <section>
    <h2>Privacy</h2>
    <div class="card">
      <Switch label="Hide chat photos" hint={privacyHint} checked={settings.privacy} onchange={(v) => set('privacy', v)}>
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M2.22 2.22a.75.75 0 0 1 1.06 0l14.5 14.5a.75.75 0 1 1-1.06 1.06l-2.4-2.4A8.6 8.6 0 0 1 10 16.5c-4.1 0-7.06-2.8-8.33-5.6a2.1 2.1 0 0 1 0-1.8 10 10 0 0 1 2.85-3.7L2.22 3.28a.75.75 0 0 1 0-1.06m3.37 4.43a8.5 8.5 0 0 0-2.55 3.08.6.6 0 0 0 0 .54C4.1 12.6 6.6 15 10 15a7 7 0 0 0 3.25-.79l-1.6-1.6A3 3 0 0 1 7.4 8.35zM10 3.5c4.1 0 7.06 2.8 8.33 5.6a2.1 2.1 0 0 1 0 1.8 10 10 0 0 1-1.7 2.47l-1.06-1.06a8.4 8.4 0 0 0 1.39-2.04.6.6 0 0 0 0-.54C15.9 7.4 13.4 5 10 5q-.9 0-1.73.2L7.06 3.98A8.7 8.7 0 0 1 10 3.5" /></svg>
        {/snippet}
      </Switch>

      <div class="block">
        <div class="label">Initials</div>
        <div class="hint">How hidden photos look. Every chat uses the same style.</div>
        <div class="styles" role="radiogroup" aria-label="Initials style">
          {#each STYLES as style (style.id)}
            <label class="style" class:picked={settings.initialsStyle === style.id}>
              <input
                type="radio"
                name="initials-style"
                value={style.id}
                checked={settings.initialsStyle === style.id}
                onchange={() => set('initialsStyle', style.id)}
              />
              <span
                class="avatar {style.id}"
                style:--custom-bg={draftInitialsColor}
                style:--custom-fg={textOn(draftInitialsColor)}
                aria-hidden="true"
              >
                {#if style.id === 'glass'}{@render samplePhoto()}{/if}
                <span class="initials">AM</span>
              </span>
              <span class="style-name">{style.label}</span>
            </label>
          {/each}
        </div>

        {#if settings.initialsStyle === 'custom'}
          <div class="custom-color" transition:slide={{ duration: ms(420), easing: spring }}>
            <div class="swatches" role="group" aria-label="Initials color">
              {#each PALETTE as color (color)}
                {@const picked = draftInitialsColor.toLowerCase() === color.toLowerCase()}
                <button
                  class="swatch"
                  class:picked
                  style:background-color={color}
                  aria-label={`Color ${paletteLabel(color)}`}
                  aria-pressed={picked}
                  onclick={() => set('initialsColor', color)}
                ></button>
              {/each}
            </div>
            <label class="picker">
              <input
                type="color"
                value={draftInitialsColor}
                oninput={(e) => (draftInitialsColor = e.currentTarget.value)}
                onchange={(e) => set('initialsColor', e.currentTarget.value)}
              />
              <span>Any color</span>
            </label>
          </div>
        {/if}
      </div>

      <Switch label="Blur chat names" hint="Hover a chat to read it" checked={settings.blurNames} onchange={(v) => set('blurNames', v)}>
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M10 2.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7M8 6a2 2 0 1 1 4 0 2 2 0 0 1-4 0m-3.5 9.25C4.5 12.9 6.95 11 10 11s5.5 1.9 5.5 4.25a.75.75 0 0 1-1.5 0c0-1.3-1.6-2.75-4-2.75s-4 1.45-4 2.75a.75.75 0 0 1-1.5 0" /></svg>
        {/snippet}
      </Switch>
      <Switch label="Blur message previews" hint="Hover a chat to read it" checked={settings.blurPreviews} onchange={(v) => set('blurPreviews', v)}>
        {#snippet icon()}
          <svg viewBox="0 0 20 20" width="20" height="20" fill="currentColor"><path d="M3 5.75A.75.75 0 0 1 3.75 5h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 5.75m0 4.25a.75.75 0 0 1 .75-.75h12.5a.75.75 0 0 1 0 1.5H3.75A.75.75 0 0 1 3 10m.75 3.5a.75.75 0 0 0 0 1.5h7.5a.75.75 0 0 0 0-1.5z" /></svg>
        {/snippet}
      </Switch>
    </div>
  </section>

  <section>
    <h2>Folders</h2>
    <div class="card">
      {#each folders as folder, i (folder.id)}
        <div
          class="folder"
          class:open={openFolder === folder.id}
          animate:flip={{ duration: ms(480), easing: spring }}
          transition:slide={{ duration: ms(380), easing: spring }}
        >
          <button class="row" aria-expanded={openFolder === folder.id} onclick={() => (openFolder = openFolder === folder.id ? null : folder.id)}>
            <span class="folder-avatar" style:background-color={safeColor(folder.color)} style:color={textOn(safeColor(folder.color))} aria-hidden="true">
              {initials(folder.name, 1)}
            </span>
            <span class="text">
              <span class="label">{folder.name}</span>
              <span class="hint">{folder.threadIds.length} {folder.threadIds.length === 1 ? 'chat' : 'chats'}</span>
            </span>
            <svg class="chevron" viewBox="0 0 20 20" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M5.47 7.47a.75.75 0 0 1 1.06 0L10 10.94l3.47-3.47a.75.75 0 1 1 1.06 1.06l-4 4a.75.75 0 0 1-1.06 0l-4-4a.75.75 0 0 1 0-1.06" /></svg>
          </button>

          {#if openFolder === folder.id}
            <div class="details" transition:slide={{ duration: ms(420), easing: spring }}>
              {#if editing === folder.id}
                <input
                  class="field"
                  bind:this={editInputEl}
                  maxlength={MAX_FOLDER_NAME}
                  bind:value={editDraft}
                  use:focusOnMount
                  onkeydown={(e) => {
                    if (e.isComposing) return;
                    if (e.key === 'Enter') void saveRename(folder.id);
                    if (e.key === 'Escape') editing = null;
                  }}
                  onblur={() => saveRename(folder.id)}
                  aria-label="Folder name"
                />
              {/if}
              <div class="swatches" role="group" aria-label="Folder color">
                {#each PALETTE as color (color)}
                  {@const picked = folder.color.toLowerCase() === color.toLowerCase()}
                  <button
                    class="swatch"
                    class:picked
                    style:background-color={color}
                    aria-label={`Color ${paletteLabel(color)}`}
                    aria-pressed={picked}
                    onclick={() => mutateFolders((f) => recolorFolder(f, folder.id, color))}
                  ></button>
                {/each}
              </div>
              <div class="buttons">
                <button
                  class="btn small"
                  onclick={() => {
                    if (editing === folder.id) {
                      editInputEl?.focus();
                      return;
                    }
                    editDraft = folder.name;
                    editing = folder.id;
                  }}>Rename</button
                >
                <button class="btn small" disabled={i === 0} onclick={() => mutateFolders((f) => moveFolder(f, folder.id, -1))}>Move up</button>
                <button class="btn small" disabled={i === folders.length - 1} onclick={() => mutateFolders((f) => moveFolder(f, folder.id, 1))}>Move down</button>
                {#if confirmingDeleteId === folder.id}
                  <button class="btn small danger-solid" onclick={() => confirmRemove(folder)}>Confirm delete</button>
                  <button class="btn small" onclick={() => (confirmingDeleteId = null)}>Cancel</button>
                {:else}
                  <button class="btn small danger" onclick={() => (confirmingDeleteId = folder.id)}>Delete</button>
                {/if}
              </div>
              {#if folder.threadIds.length}
                <ul class="chats">
                  {#each folder.threadIds as threadId (threadId)}
                    <li>
                      <a href={`https://www.messenger.com/t/${encodeURIComponent(threadId)}/`} target="_blank" rel="noreferrer">{nameOf(threadId)}</a>
                      <button
                        class="remove"
                        title="Remove from folder"
                        aria-label={`Remove ${nameOf(threadId)} from ${folder.name}`}
                        onclick={() => removeChat(folder.id, threadId)}
                      >
                        <svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M5.47 5.47a.75.75 0 0 1 1.06 0L10 8.94l3.47-3.47a.75.75 0 1 1 1.06 1.06L11.06 10l3.47 3.47a.75.75 0 1 1-1.06 1.06L10 11.06l-3.47 3.47a.75.75 0 0 1-1.06-1.06L8.94 10 5.47 6.53a.75.75 0 0 1 0-1.06" /></svg>
                      </button>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="empty">Right-click a chat on messenger.com to add it here.</p>
              {/if}
            </div>
          {/if}
        </div>
      {:else}
        <p class="empty pad">No folders yet. Name one below, or right-click a chat on messenger.com.</p>
      {/each}

      <form class="new" onsubmit={addFolder}>
        <input class="field" placeholder="New folder name" maxlength={MAX_FOLDER_NAME} bind:value={newName} aria-label="New folder name" />
        <button class="btn primary" type="submit" disabled={!newName.trim() || addingFolder}>Create</button>
      </form>
    </div>
  </section>

  <section>
    <h2>Backup</h2>
    <div class="card pad-card">
      <p class="hint">Folders are stored only in this browser. Export them to move them to another browser.</p>
      <div class="buttons">
        <button class="btn" onclick={exportBackup}>Export folders</button>
        <button class="btn" onclick={() => fileInput?.click()}>Import folders</button>
        <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={importBackup} />
      </div>
      {#if pendingImport}
        <div class="confirm-bar">
          <p class="hint">
            Replace your {folders.length} folder{folders.length === 1 ? '' : 's'} with the {pendingImport.folders.length} in this file?
          </p>
          <div class="buttons">
            <button class="btn small primary" onclick={confirmImport}>Replace folders</button>
            <button class="btn small" onclick={() => (pendingImport = null)}>Cancel</button>
          </div>
        </div>
      {/if}
      <p class="notice" class:hidden={!notice} role="status">{notice}</p>
    </div>
  </section>

  <section>
    <h2>Keyboard shortcuts</h2>
    <div class="card pad-card">
      <dl class="keys">
        {#each shortcuts as s (s.name)}
          <dt>{s.description}</dt>
          <dd><kbd>{s.shortcut}</kbd></dd>
        {/each}
      </dl>
      <p class="hint">
        Change them on your browser's extension shortcuts page: chrome://extensions/shortcuts in Chrome, edge://extensions/shortcuts in Edge,
        or Add-ons Manager → gear menu → Manage Extension Shortcuts in Firefox.
      </p>
    </div>
  </section>

  <section>
    <h2>About</h2>
    <div class="card pad-card">
      <dl class="about">
        <dt>Developer</dt>
        <dd><a href={DEVELOPER_URL} target="_blank" rel="noreferrer">VoxDroid</a></dd>
        <dt>Repository</dt>
        <dd><a href={REPO_URL} target="_blank" rel="noreferrer">VoxDroid/Messenger-Extension</a></dd>
        {#if version}
          <dt>Version</dt>
          <dd>v{version}</dd>
        {/if}
        <dt>License</dt>
        <dd>MIT</dd>
      </dl>
      <div class="buttons about-links">
        <a class="btn small" href={REPO_URL} target="_blank" rel="noreferrer">Source code</a>
        <a class="btn small" href={`${REPO_URL}/releases`} target="_blank" rel="noreferrer">Releases</a>
        <a class="btn small" href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer">Report an issue</a>
      </div>
    </div>
  </section>
</main>

<style>
  main {
    max-width: 680px;
    margin: 0 auto;
    padding: 32px 16px 64px;
  }

  header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
    margin-bottom: 24px;
  }

  header > div {
    flex: 1;
    min-width: 0;
  }

  h1 {
    margin: 0;
    font-size: 24px;
    font-weight: 700;
    line-height: 1.2;
  }

  .sub {
    margin: 2px 0 0;
    color: var(--secondary-text);
    font-size: 13px;
  }

  section {
    margin-top: 20px;
  }

  h2 {
    margin: 0 0 8px 8px;
    font-size: 17px;
    font-weight: 600;
  }

  .card {
    padding: 8px;
    border-radius: 8px;
    background: var(--card-background);
    box-shadow: 0 1px 2px var(--shadow-1);
  }

  .pad-card {
    padding: 16px;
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

  button.row:hover {
    background: var(--hover-overlay);
  }

  .static-row {
    cursor: default;
  }

  .row input[type='range'] {
    width: 100%;
    margin: 6px 0 0;
    accent-color: var(--primary-button-background);
  }

  .value {
    width: 56px;
    color: var(--secondary-text);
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
    background: var(--secondary-button-background);
    color: var(--primary-icon);
  }

  .folder-avatar {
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
    font-weight: 500;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .hint {
    margin: 0;
    color: var(--secondary-text);
    font-size: 13px;
  }

  /* ---------- initials style ---------- */

  .block {
    padding-block: 10px 12px;
    padding-inline: 56px 8px;
  }

  .styles {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 12px;
  }

  .style {
    position: relative;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 6px;
    width: 88px;
    padding: 10px 0 8px;
    border-radius: 8px;
    cursor: pointer;
    transition:
      background-color 0.25s var(--mce-smooth),
      color 0.25s var(--mce-smooth),
      transform 0.45s var(--mce-spring);
  }

  .style:active {
    transform: scale(0.95);
    transition-duration: 0.12s;
  }

  .style.picked .avatar {
    animation: picked 0.5s var(--mce-spring);
  }

  @keyframes picked {
    from {
      transform: scale(0.86);
    }
  }

  .style:hover {
    background: var(--hover-overlay);
  }

  .style.picked {
    background: var(--primary-deemphasized-button-background);
    color: var(--primary-deemphasized-button-text);
  }

  .style input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .style:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .style-name {
    font-size: 13px;
    font-weight: 600;
  }

  .avatar {
    position: relative;
    display: grid;
    place-items: center;
    width: 56px;
    height: 56px;
    overflow: hidden;
    border-radius: 50%;
  }

  .avatar :global(.photo) {
    position: absolute;
    inset: 0;
  }

  .initials {
    position: relative;
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    border-radius: 50%;
    font-size: 20px;
    font-weight: 600;
    line-height: 1;
  }

  /* The same four looks as page.css applies on messenger.com. */
  .avatar.glass :global(.photo) {
    filter: blur(12px) saturate(1.4) brightness(0.8);
    transform: scale(1.3);
  }

  .avatar.glass .initials {
    background: rgb(255 255 255 / 0.12);
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.22);
    color: #fff;
    text-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
  }

  .avatar.neutral .initials {
    background: color-mix(in srgb, var(--primary-text) 12%, var(--messenger-card-background));
    color: var(--secondary-text);
  }

  .avatar.accent .initials {
    background: var(--primary-deemphasized-button-background);
    color: var(--primary-deemphasized-button-text);
  }

  .style.picked .avatar.accent .initials {
    box-shadow: inset 0 0 0 1px var(--primary-deemphasized-button-text);
  }

  .avatar.custom .initials {
    background: var(--custom-bg);
    color: var(--custom-fg);
  }

  .custom-color {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 16px;
    margin-top: 12px;
  }

  .picker {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: 13px;
    cursor: pointer;
  }

  .picker input {
    width: 28px;
    height: 28px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    cursor: pointer;
  }

  .picker input::-webkit-color-swatch-wrapper {
    padding: 0;
  }

  .picker input::-webkit-color-swatch {
    border: 1px solid var(--divider);
    border-radius: 50%;
  }

  .picker input::-moz-color-swatch {
    border: 1px solid var(--divider);
    border-radius: 50%;
  }

  /* ---------- folders ---------- */

  .chevron {
    flex: none;
    color: var(--secondary-icon);
    transition: transform 0.5s var(--mce-spring);
  }

  .folder.open .chevron {
    transform: rotate(180deg);
  }

  .details {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding-block: 4px 16px;
    padding-inline: 56px 8px;
  }

  .swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .swatch {
    width: 24px;
    height: 24px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    cursor: pointer;
    transition:
      box-shadow 0.3s var(--mce-smooth),
      transform 0.45s var(--mce-spring);
  }

  .swatch:hover {
    transform: scale(1.12);
  }

  .swatch:active {
    transform: scale(0.92);
    transition-duration: 0.12s;
  }

  .swatch.picked {
    box-shadow:
      0 0 0 2px var(--card-background),
      0 0 0 4px var(--primary-text);
  }

  .buttons {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .btn {
    display: inline-flex;
    align-items: center;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 6px;
    background: var(--secondary-button-background);
    color: var(--secondary-button-text);
    font-weight: 600;
    text-decoration: none;
    cursor: pointer;
    transition:
      background-color 0.2s var(--mce-smooth),
      transform 0.4s var(--mce-spring);
  }

  .btn:active:not(:disabled) {
    transform: scale(0.96);
    transition-duration: 0.12s;
  }

  .btn.small {
    height: 32px;
    font-size: 13px;
  }

  .btn:hover:not(:disabled) {
    filter: brightness(0.95);
  }

  .btn:disabled {
    opacity: 0.4;
    cursor: default;
  }

  .btn.primary {
    background: var(--primary-button-background);
    color: var(--primary-button-text);
  }

  .btn.danger {
    color: var(--negative);
  }

  .btn.danger-solid {
    background: var(--negative-solid);
    color: #fff;
  }

  .pad-card .buttons {
    margin-top: 12px;
  }

  .confirm-bar {
    margin-top: 12px;
    padding: 10px 12px;
    border-radius: 6px;
    background: var(--comment-background);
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
    color: var(--primary-text);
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
    color: var(--secondary-icon);
    cursor: pointer;
  }

  .remove:hover {
    background: var(--hover-overlay);
  }

  .empty,
  .notice {
    margin: 0;
    color: var(--secondary-text);
    font-size: 13px;
  }

  .empty.pad {
    padding: 8px 8px 4px;
  }

  .notice {
    margin-top: 12px;
  }

  .notice.hidden {
    margin-top: 0;
  }

  .new {
    display: flex;
    gap: 8px;
    padding: 8px;
  }

  .field {
    flex: 1;
    min-width: 0;
    height: 36px;
    padding: 0 12px;
    border: 0;
    border-radius: 18px;
    background: var(--comment-background);
    outline: 2px solid transparent;
  }

  .field:focus-visible {
    box-shadow: 0 0 0 2px var(--accent);
  }

  .field::placeholder {
    color: var(--placeholder-text);
  }

  /* ---------- shortcuts ---------- */

  .keys {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 10px 16px;
    margin: 0 0 12px;
  }

  .keys dt {
    font-weight: 500;
  }

  .keys dd {
    margin: 0;
  }

  kbd {
    padding: 2px 8px;
    border-radius: 6px;
    background: var(--secondary-button-background);
    font-family: inherit;
    font-size: 13px;
    font-weight: 600;
  }

  /* ---------- about ---------- */

  .about {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: 10px 20px;
    margin: 0 0 14px;
    align-items: baseline;
  }

  .about dt {
    color: var(--secondary-text);
    font-size: 13px;
    font-weight: 500;
  }

  .about dd {
    margin: 0;
    font-weight: 500;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .about a {
    color: var(--accent);
    text-decoration: none;
  }

  .about a:hover {
    text-decoration: underline;
  }

  .about-links a.btn {
    text-decoration: none;
  }
</style>
