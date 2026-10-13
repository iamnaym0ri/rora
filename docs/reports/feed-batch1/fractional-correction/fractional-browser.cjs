async (page) => {
  return page.evaluate(async () => {
    const {createFriendsScrollRestore} = await import('/src/main/feed/friendsScrollRestore.js');
    const {createFriendsScrollRestore: original} = await import('/output/playwright/feed-friends-correction/r8ScrollRestore.js');
    const assert = (ok, message) => { if (!ok) throw Error(message); };
    // Real layout/scroll setters. CSS zoom reproduces Android's physical-pixel
    // quantization without overriding scrollTop or accessing the owner's phone.
    const list = document.createElement('div');
    list.style.cssText = 'position:fixed;top:0;left:0;width:349px;height:208px;overflow:auto;zoom:2.8125;padding:0;border:0';
    const child = document.createElement('div');
    child.style.height = '218.4px';
    list.append(child); document.body.append(list);
    try {
      list.scrollTop = 1000;
      const target = list.scrollTop, range = list.scrollHeight - list.clientHeight;
      assert(target === 10.311111450195312 && range === 10, 'Fractional layout fixture did not reproduce Android dimensions');
      list.scrollTop = 0;
      const before = original({scrollTop: target, current: () => true}).restore(() => list);
      assert(before === false && list.scrollTop === 0, 'Exact R8 must reproduce the failure');
      const restore = createFriendsScrollRestore({scrollTop: target, current: () => true});
      assert(restore.restore(() => list) && list.scrollTop === target, 'Successor must restore the actual fractional position');
      const actual = list.scrollTop;
      list.scrollTop = 4;
      const later = list.scrollTop;
      assert(restore.restore(() => list) && list.scrollTop === later, 'Later measurement overwrote subsequent scrolling');
      const pending = createFriendsScrollRestore({scrollTop: target, current: () => true});
      child.style.height = '215px'; list.scrollTop = 0;
      assert(!pending.restore(() => list) && list.scrollTop === 0, 'Genuinely insufficient range consumed the target');
      child.style.height = '218.4px';
      assert(pending.restore(() => list) && list.scrollTop === target, 'Target did not survive insufficient range');
      return {target, integerRange: range, r8: {restored: before, actual: 0}, successor: {restored: true, actual}, laterScrollPreserved: later, insufficientLayoutRetained: true};
    } finally { list.remove(); }
  });
}
