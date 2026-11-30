// A tiny publish/subscribe bus: the simulation announces what happened (a broadside, a hit, a
// sail sighted) and sound, effects and the HUD each react without the rules knowing about them.

export function createEventBus() {
  const handlers = new Map();
  return {
    on(type, fn) {
      if (!handlers.has(type)) handlers.set(type, []);
      handlers.get(type).push(fn);
    },
    emit(type, data) {
      const list = handlers.get(type);
      if (list) for (const fn of list) fn(data);
      const any = handlers.get('*');
      if (any) for (const fn of any) fn(type, data);
    },
  };
}
