<script lang="ts">
  import { onMount } from 'svelte';
  import {
    createFolder,
    deleteFolder,
    moveFolder,
    parseFolders,
    recolorFolder,
    removeThread,
    renameFolder,
    MAX_FOLDER_NAME,
    type Folder,
  } from '@/lib/folders';
  import {
    DEFAULT_SETTINGS,
    DOCK_WIDTH_MAX,
    DOCK_WIDTH_MIN,
    foldersItem,
    getSettings,
    settingsItem,
    threadNamesItem,
    updateFolders,
    updateSettings,
    type Settings,
  } from '@/lib/storage';
  import { PALETTE } from '@/lib/text';
  import Switch from './Switch.svelte';

  let settings = $state<Settings>({ ...DEFAULT_SETTINGS });
  let folders = $state<Folder[]>([]);
  let names = $state<Record<string, string>>({});
  let openFolder = $state<string | null>(null);
  let editing = $state<string | null>(null);
  let editDraft = $state('');
  let newName = $state('');
  let notice = $state('');
  let fileInput = $state<HTMLInputElement>();

  const version = browser.runtime.getManifest().version;

  onMount(() => {
    void (async () => {
      settings = await getSettings();
      folders = await foldersItem.getValue();
      names = await threadNamesItem.getValue();
    })();
    const stops = [
      settingsItem.watch((v) => (settings = { ...DEFAULT_SETTINGS, ...v })),
      foldersItem.watch((v) => (folders = v ?? [])),
      threadNamesItem.watch((v) => (names = v ?? {})),
    ];
    return () => stops.forEach((stop) => stop());
  });

  function set<K extends keyof Settings>(key: K, value: Settings[K]) {
    settings[key] = value;
    void updateSettings({ [key]: value });
  }

  function flash(text: string) {
    notice = text;
    setTimeout(() => (notice = ''), 3000);
  }

  async function addFolder(e: SubmitEvent) {
    e.preventDefault();
    if (!newName.trim()) return;
    await updateFolders((f) => createFolder(f, newName));
    newName = '';
  }

  async function saveRename(id: string) {
    if (editDraft.trim()) await updateFolders((f) => renameFolder(f, id, editDraft));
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
      settings,
      folders,
      threadNames: names,
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `chatdock-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function importBackup(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    (e.currentTarget as HTMLInputElement).value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const imported = parseFolders(Array.isArray(data) ? data : data.folders);
      if (!confirm(`Replace your ${folders.length} folder(s) with the ${imported.length} in this file?`)) return;
      await foldersItem.setValue(imported);
      if (data && typeof data.threadNames === 'object' && data.threadNames) {
        const clean = Object.fromEntries(
          Object.entries(data.threadNames as Record<string, unknown>).filter(
            ([k, v]) => /^[\w-]+$/.test(k) && typeof v === 'string',
          ),
        ) as Record<string, string>;
        await threadNamesItem.setValue({ ...names, ...clean });
      }
      flash(`Imported ${imported.length} folder(s).`);
    } catch (err) {
      flash(`Could not import: ${(err as Error).message}`);
    }
  }

  function focusOnMount(node: HTMLInputElement) {
    node.focus();
    node.select();
  }
</script>

<main>
  <header>
    <img src="/icon/48.png" alt="" width="32" height="32" />
    <div>
      <h1>ChatDock</h1>
      <p>for Messenger · v{version}</p>
    </div>
    <a class="open" href="https://www.messenger.com/" target="_blank" rel="noreferrer">Open Messenger</a>
  </header>

  <section aria-labelledby="view-title">
    <h2 id="view-title">Chat list</h2>
    <Switch
      label="Collapse to icons"
      hint="Only chat photos stay. Alt+Shift+C"
      checked={settings.collapsed}
      onchange={(v) => set('collapsed', v)}
    />
    <label class="slider" class:dim={!settings.collapsed}>
      <span>Dock width</span>
      <input
        type="range"
        min={DOCK_WIDTH_MIN}
        max={DOCK_WIDTH_MAX}
        step="4"
        value={settings.dockWidth}
        oninput={(e) => set('dockWidth', Number(e.currentTarget.value))}
      />
      <output>{settings.dockWidth}px</output>
    </label>
  </section>

  <section aria-labelledby="privacy-title">
    <h2 id="privacy-title">Privacy</h2>
    <Switch
      label="Hide chat photos"
      hint="Show initials instead. Alt+Shift+P"
      checked={settings.privacy}
      onchange={(v) => set('privacy', v)}
    />
    <Switch
      label="Blur chat names"
      hint="Hover a chat to read it."
      checked={settings.blurNames}
      onchange={(v) => set('blurNames', v)}
    />
    <Switch
      label="Blur message previews"
      hint="Hover a chat to read it."
      checked={settings.blurPreviews}
      onchange={(v) => set('blurPreviews', v)}
    />
  </section>

  <section aria-labelledby="folders-title">
    <h2 id="folders-title">Folders</h2>
    <Switch
      label="Show folder bar"
      hint="Folder chips above the chat list."
      checked={settings.showFolders}
      onchange={(v) => set('showFolders', v)}
    />

    {#if folders.length === 0}
      <p class="empty">No folders yet. Add one here, or hover a chat on Messenger and press its folder button.</p>
    {/if}

    <ul class="folders">
      {#each folders as folder, i (folder.id)}
        <li>
          <div class="folder-row">
            <button
              class="expand"
              aria-expanded={openFolder === folder.id}
              aria-label={`Show chats in ${folder.name}`}
              onclick={() => (openFolder = openFolder === folder.id ? null : folder.id)}
            >
              <span class="dot" style:background={folder.color}></span>
            </button>
            {#if editing === folder.id}
              <input
                class="rename"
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
            {:else}
              <button class="name" onclick={() => (openFolder = openFolder === folder.id ? null : folder.id)}>
                {folder.name}
                <span class="muted">{folder.threadIds.length}</span>
              </button>
            {/if}
            <div class="actions">
              <button title="Move up" aria-label="Move up" disabled={i === 0} onclick={() => updateFolders((f) => moveFolder(f, folder.id, -1))}>↑</button>
              <button title="Move down" aria-label="Move down" disabled={i === folders.length - 1} onclick={() => updateFolders((f) => moveFolder(f, folder.id, 1))}>↓</button>
              <button
                title="Rename"
                aria-label="Rename"
                onclick={() => {
                  editDraft = folder.name;
                  editing = folder.id;
                }}>✎</button
              >
              <button title="Delete" aria-label="Delete" class="danger" onclick={() => remove(folder)}>✕</button>
            </div>
          </div>

          {#if openFolder === folder.id}
            <div class="details">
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
              {#if folder.threadIds.length === 0}
                <p class="empty">No chats in this folder yet.</p>
              {:else}
                <ul class="chats">
                  {#each folder.threadIds as threadId (threadId)}
                    <li>
                      <a href={`https://www.messenger.com/t/${threadId}/`} target="_blank" rel="noreferrer">
                        {names[threadId] ?? `Chat ${threadId}`}
                      </a>
                      <button
                        aria-label={`Remove ${names[threadId] ?? 'chat'} from ${folder.name}`}
                        title="Remove from folder"
                        onclick={() => updateFolders((f) => removeThread(f, folder.id, threadId))}>✕</button
                      >
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>

    <form class="add" onsubmit={addFolder}>
      <input placeholder="New folder name" maxlength={MAX_FOLDER_NAME} bind:value={newName} aria-label="New folder name" />
      <button type="submit" disabled={!newName.trim()}>Add</button>
    </form>
  </section>

  <section aria-labelledby="backup-title">
    <h2 id="backup-title">Backup</h2>
    <div class="backup">
      <button onclick={exportBackup}>Export</button>
      <button onclick={() => fileInput?.click()}>Import</button>
      <input bind:this={fileInput} type="file" accept="application/json,.json" hidden onchange={importBackup} />
    </div>
    {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  </section>

  <footer>Everything stays in this browser. Nothing is sent anywhere.</footer>
</main>
