<script lang="ts">
  interface Props {
    label: string;
    hint?: string;
    checked: boolean;
    onchange: (checked: boolean) => void;
  }

  let { label, hint, checked, onchange }: Props = $props();
</script>

<label class="switch-row">
  <span class="text">
    <span class="label">{label}</span>
    {#if hint}<span class="hint">{hint}</span>{/if}
  </span>
  <input type="checkbox" role="switch" {checked} onchange={(e) => onchange(e.currentTarget.checked)} />
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
</label>

<style>
  .switch-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 8px 10px;
    border-radius: 8px;
    cursor: pointer;
  }

  .switch-row:hover {
    background: var(--hover);
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    gap: 2px;
  }

  .label {
    font-weight: 600;
  }

  .hint {
    color: var(--muted);
    font-size: 12px;
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 40px;
    height: 24px;
    border-radius: 12px;
    background: var(--track);
    transition: background 0.15s ease;
  }

  .thumb {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.3);
    transition: transform 0.15s ease;
  }

  input:checked + .track {
    background: var(--accent-gradient);
  }

  input:checked + .track .thumb {
    transform: translateX(16px);
  }

  input:focus-visible + .track {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
</style>
