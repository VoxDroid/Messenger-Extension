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
  const baseId = $props.id();
  const labelId = `${baseId}-label`;
  const hintId = `${baseId}-hint`;
</script>

<label class="row">
  <span class="icon-circle" aria-hidden="true">{@render icon()}</span>
  <span class="text">
    <span class="label" id={labelId}>{label}</span>
    {#if hint}<span class="hint" id={hintId}>{hint}</span>{/if}
  </span>
  <input
    type="checkbox"
    role="switch"
    {checked}
    aria-labelledby={labelId}
    aria-describedby={hint ? hintId : undefined}
    onchange={(e) => onchange(e.currentTarget.checked)}
  />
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
    transition: background-color 0.3s var(--mce-smooth, ease);
  }

  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: #fff;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.2);
    transition:
      transform 0.5s var(--mce-spring, ease),
      width 0.3s var(--mce-spring, ease);
  }

  /* Pressed, the thumb stretches toward where it will go, like a native switch. */
  :active > input + .track .thumb {
    width: 20px;
  }

  :active > input:checked + .track .thumb {
    transform: translateX(12px);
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

  @media (prefers-reduced-motion: reduce) {
    .track,
    .thumb {
      transition: none;
    }
  }
</style>
