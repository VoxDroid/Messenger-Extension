<!-- A menu row with an icon, a label and a switch, laid out like Messenger's settings rows. -->
<script lang="ts">
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    hint?: string;
    checked: boolean;
    icon: Snippet;
    onchange: (checked: boolean) => void;
  }

  let { label, hint, checked, icon, onchange }: Props = $props();
</script>

<label class="row">
  <span class="icon-circle" aria-hidden="true">{@render icon()}</span>
  <span class="text">
    <span class="label">{label}</span>
    {#if hint}<span class="hint">{hint}</span>{/if}
  </span>
  <input type="checkbox" role="switch" {checked} onchange={(e) => onchange(e.currentTarget.checked)} />
  <span class="track" aria-hidden="true"><span class="thumb"></span></span>
</label>

<style>
  .row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 52px;
    padding: 6px 8px;
    border-radius: 6px;
    cursor: pointer;
  }

  .row:hover {
    background: var(--hover-overlay, rgb(0 0 0 / 0.05));
  }

  .icon-circle {
    display: grid;
    flex: none;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: var(--secondary-button-background, #e4e6eb);
    color: var(--primary-icon, #050505);
  }

  .text {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }

  .label {
    font-size: 15px;
    font-weight: 500;
  }

  .hint {
    color: var(--secondary-text, #65676b);
    font-size: 13px;
  }

  input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .track {
    position: relative;
    flex: none;
    width: 36px;
    height: 20px;
    border-radius: 10px;
    background: var(--disabled-icon, #bcc0c4);
    transition: background-color 0.12s;
  }

  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    transition: transform 0.12s;
  }

  input:checked + .track {
    background: var(--primary-button-background, #0866ff);
  }

  input:checked + .track .thumb {
    transform: translateX(16px);
  }

  input:focus-visible + .track {
    outline: 2px solid var(--accent, #0866ff);
    outline-offset: 2px;
  }
</style>
