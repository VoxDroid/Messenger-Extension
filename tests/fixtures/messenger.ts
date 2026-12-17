/**
 * A made-up chat list with the same element structure as messenger.com
 * (December 2026): ARIA roles, chat links, nesting and inline styles match,
 * the generated class names and real chat data are left out.
 */
export interface FakeChat {
  id: string;
  name: string;
  group?: boolean;
  e2ee?: boolean;
  unread?: boolean;
  preview?: string;
  /** Emoji at the end of the name, rendered as <img alt> like Messenger does. */
  emoji?: string;
}

function nameMarkup(chat: FakeChat): string {
  const emoji = chat.emoji ? `<span><img height="16" width="16" alt="${chat.emoji}" src="data:,"></span>` : '';
  if (chat.group) {
    return `<span dir="auto"><span><div>Group chat: ${chat.name}${chat.emoji ?? ''}</div><span aria-hidden="true">${chat.name}${emoji}</span></span></span>`;
  }
  return `<span dir="auto"><span>${chat.name}${emoji}</span></span>`;
}

function rowMarkup(chat: FakeChat): string {
  const href = `https://www.messenger.com/${chat.e2ee ? 'e2ee/' : ''}t/${chat.id}/`;
  const unreadLabel = chat.unread ? '<div>Unread message:</div>' : '';
  const dot = chat.unread
    ? '<div aria-hidden="true" role="button" tabindex="-1"><span data-visualcompletion="ignore"></span></div>'
    : '';
  return `
  <div style="">
    <div><div><div>
      <div role="row">
        <div role="gridcell"><div><div><div>
          <a aria-current="false" href="${href}" role="link" tabindex="0">
            <div style="--x-paddingInline: 8px;">
              <div>
                <div><div>
                  <div data-visualcompletion="ignore-dynamic">
                    <div style="height: 56px; width: 56px;"><div style="--x-paddingTop: 100%;"><img alt="" src="data:,"></div></div>
                  </div>
                </div></div>
                <div><div><div>
                  ${nameMarkup(chat)}
                  <div style="height: 8px;"></div>
                  <div><span>${unreadLabel}<span dir="auto"><span>${chat.preview ?? 'Hello'}</span></span></span>
                    <span dir="auto"><span aria-hidden="true">·</span></span>
                    <span><abbr aria-label="a day ago"><span>1d</span></abbr></span></div>
                </div></div></div>
                <div><div><div>${dot}</div></div></div>
              </div>
            </div>
          </a>
        </div></div></div></div>
        <div data-visualcompletion="ignore"><div role="gridcell"><div><div>
          <div aria-label="More options for ${chat.name}" role="button" tabindex="0"><svg></svg></div>
        </div></div></div></div>
      </div>
    </div></div></div>
  </div>`;
}

export function messengerPage(chats: FakeChat[]): string {
  return `
  <div role="navigation" aria-label="Inbox switcher"><a href="https://www.messenger.com/t/">Chats</a></div>
  <div role="navigation" aria-label="Thread list">
    <div>
      <div><div>
        <div><h1><span dir="auto"><a href="https://www.messenger.com/t/">Chats</a></span></h1></div>
        <div><div class="group">
          <span class="btn-wrap"><a aria-label="Facebook" href="https://www.facebook.com/" role="link" tabindex="0"><div><svg width="20" height="20"><path></path></svg></div><div>3 notifications</div></a></span>
          <span class="btn-wrap"><div aria-label="Start a new message" role="button" tabindex="0" class="x1 x2"><svg width="20" height="20" class="icon" style="--x-color: var(--primary-icon);"><path></path></svg><div role="none" class="overlay"></div></div></span>
        </div></div>
      </div></div>
      <div><div><input role="combobox" aria-label="Search Messenger"></div></div>
      <div><div data-visualcompletion="ignore"></div></div>
      <div><div><div aria-label="Chats" role="grid"><div><div><div></div>
        <div>${chats.map(rowMarkup).join('')}</div>
      </div></div></div></div></div>
    </div>
  </div>
  <div role="main"><div role="grid"><div role="row"><a href="https://www.messenger.com/t/999/">not a chat row</a></div></div></div>`;
}

export const CHATS: FakeChat[] = [
  { id: '1001', name: 'wonder team', group: true, emoji: '🐣' },
  { id: '1002', name: 'Study Group 4B', group: true, unread: true, preview: 'Ana: see you' },
  { id: '2001', name: 'Sam Rivera', e2ee: true, preview: 'You: ok' },
  { id: '2002', name: 'Lee Park', e2ee: true, unread: true },
];
