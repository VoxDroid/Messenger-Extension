<!--
  A card beside the chat list with the hovered chat's whole last message.
  Messenger already puts the full text in each row and only cuts it short
  with CSS, so the card reads it from there; nothing is fetched. Moving to
  another chat glides the open card to it.
-->
<script lang="ts">
  import { onDestroy } from 'svelte';
  import { placePopover, hidePopover } from './actions';
  import { hoverLeave } from './hover';
  import { ui, type Hover } from './state.svelte';

  let el = $state<HTMLElement>();
  /** The last card shown, kept while the card fades out. */
  let shown = $state<Hover | null>(null);

  $effect.pre(() => {
    if (ui.hover) shown = ui.hover;
  });

  $effect(() => {
    const hover = ui.hover;
    if (hover && el) placePopover(el, hover.x, hover.y);
    else hidePopover(el);
  });

  onDestroy(hoverLeave);
</script>

<div class="card" popover="manual" bind:this={el} aria-hidden="true">
  {#if shown}
    {@const h = shown}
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
    max-height: min(400px, 70vh);
    margin: 0;
    padding: 10px 12px;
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
    pointer-events: none;
  }

  /*
   * Grows from where it was opened and fades, on a spring; fades out on close.
   * Once open, moving it glides (--mce-glide is set by placePopover).
   */
  .card {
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

  .card:popover-open {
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
    .card:popover-open {
      opacity: 0;
      transform: scale(0.96);
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .card,
    .card:popover-open {
      transform: none;
      transition: opacity 0.12s linear, display 0.12s allow-discrete, overlay 0.12s allow-discrete;
    }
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
