<!--
  A card beside the chat list with the hovered chat's whole last message.
  Messenger already puts the full text in each row and only cuts it short
  with CSS, so the card reads it from there; nothing is fetched.
-->
<script lang="ts">
  import { placePopover, hidePopover } from './actions';
  import { ui } from './state.svelte';

  let el = $state<HTMLElement>();

  $effect(() => {
    const hover = ui.hover;
    if (hover && el) placePopover(el, hover.x, hover.y);
    else hidePopover(el);
  });
</script>

<div class="card" popover="manual" bind:this={el} role="tooltip">
  {#if ui.hover}
    {@const h = ui.hover}
    <div class="head">
      <span class="name">{h.name}</span>
      {#if h.time}<span class="time">{h.time}</span>{/if}
    </div>
    {#if h.text}
      <p class="text" class:unread={h.unread}>{h.text}</p>
    {:else}
      <p class="text empty">No message preview</p>
    {/if}
  {/if}
</div>

<style>
  .card {
    position: fixed;
    inset: auto;
    width: max-content;
    max-width: 320px;
    margin: 0;
    padding: 10px 12px;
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
    pointer-events: none;
  }

  .head {
    display: flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .name {
    overflow: hidden;
    font-weight: 600;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .time {
    flex: none;
    color: var(--secondary-text, #65676b);
    font-size: 13px;
  }

  .text {
    display: -webkit-box;
    margin: 2px 0 0;
    overflow: hidden;
    color: var(--secondary-text, #65676b);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 12;
    line-clamp: 12;
  }

  .text.unread {
    color: var(--primary-text, #050505);
    font-weight: 600;
  }

  .text.empty {
    font-style: italic;
  }
</style>
