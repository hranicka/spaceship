/* tiny action bus: DOM buttons and scenes talk through named actions,
   so keyboard, mouse and touch all reach the same handlers */
const subs = new Set();

export const emitAction = name => { for (const fn of subs) fn(name); };
export const onAction = fn => { subs.add(fn); return () => subs.delete(fn); };
