/** Every shortcut, in one list, for the settings window. */
export const SHORTCUTS: { group: string; items: [keys: string, does: string][] }[] = [
  { group: 'Tabs and panes', items: [
    ['Ctrl+T', 'New tab'], ['Ctrl+W', 'Close tab'], ['Ctrl+Shift+T', 'Reopen closed tab'],
    ['Ctrl+Tab', 'Next tab'], ['Ctrl+Shift+Tab', 'Previous tab'], ['Ctrl+1 to 9', 'Go to a tab'],
    ['Ctrl+\\', 'Split view on or off'], ['F6', 'Switch pane'],
  ] },
  { group: 'Moving around', items: [
    ['Alt+Left or Backspace', 'Back'], ['Alt+Right', 'Forward'], ['Alt+Up', 'Up one folder'],
    ['Ctrl+L or Alt+D', 'Type a folder path'], ['Ctrl+F or F3', 'Search'], ['F5', 'Refresh'],
    ['Type a name', 'Jump to it'],
  ] },
  { group: 'Files', items: [
    ['Enter', 'Open'], ['Space', 'Preview'], ['F2', 'Rename'], ['Ctrl+Shift+N', 'New folder'],
    ['Ctrl+C, X, V', 'Copy, cut, paste'], ['Ctrl+Shift+C', 'Copy path'], ['Ctrl+A', 'Select all'],
    ['Delete or Ctrl+D', 'Move to Recycle Bin'],
  ] },
  { group: 'View and app', items: [
    ['Ctrl+Shift+1', 'Extra large icons'], ['Ctrl+Shift+2', 'Large icons'], ['Ctrl+Shift+3', 'Details list'],
    ['Ctrl+H', 'Hidden files'], ['Alt+P', 'Details panel'], ['Ctrl+K', 'Command search'],
    ['Ctrl+,', 'Settings'], ['F1', 'Shortcuts'],
  ] },
]
