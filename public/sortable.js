// Drag to reorder: the held row floats under the pointer, the others slide out of the way,
// and it settles into place on drop. Works with mouse and touch.
export function makeSortable(root, options) {
  const { itemSelector, listSelector, handleSelector = ".drag-handle", keyOf, onDrop, makeGhost } = options;
  let drag = null;

  function scrollParentOf(node) {
    let el = node.parentElement;
    while (el && el !== document.body) {
      const style = getComputedStyle(el);
      if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) return el;
      el = el.parentElement;
    }
    return null;
  }

  function rectsOf(list) {
    const map = new Map();
    list.querySelectorAll(":scope > " + itemSelector).forEach((node) => {
      map.set(node, node.getBoundingClientRect());
    });
    return map;
  }

  function animateFrom(before) {
    before.forEach((oldRect, node) => {
      if (node === drag.item) return;
      const newRect = node.getBoundingClientRect();
      const dx = oldRect.left - newRect.left;
      const dy = oldRect.top - newRect.top;
      if (!dx && !dy) return;
      node.style.transition = "none";
      node.style.transform = `translate(${dx}px, ${dy}px)`;
      requestAnimationFrame(() => {
        node.style.transition = "transform 180ms ease";
        node.style.transform = "";
      });
    });
  }

  function placeholderMove(clientX, clientY) {
    drag.ghost.style.visibility = "hidden";
    const under = document.elementFromPoint(clientX, clientY);
    drag.ghost.style.visibility = "";
    const list = under?.closest(listSelector);
    if (!list || !root.contains(list)) return;
    const siblings = [...list.querySelectorAll(":scope > " + itemSelector)].filter((n) => n !== drag.item);
    let before = null;
    for (const node of siblings) {
      const rect = node.getBoundingClientRect();
      const sameRow = clientY >= rect.top && clientY <= rect.bottom;
      const isBefore = sameRow ? clientX < rect.left + rect.width / 2 : clientY < rect.top + rect.height / 2;
      if (isBefore) {
        before = node;
        break;
      }
    }
    if (drag.item.parentElement === list && drag.item.nextElementSibling === before) return;
    if (!before && drag.item.parentElement === list && !siblings.some((n) => n.compareDocumentPosition(drag.item) & Node.DOCUMENT_POSITION_PRECEDING)) {
      return;
    }
    const lists = new Set([list, drag.item.parentElement]);
    const snapshots = [...lists].map(rectsOf);
    list.insertBefore(drag.item, before);
    snapshots.forEach(animateFrom);
  }

  function onMove(event) {
    if (!drag || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    drag.lastX = event.clientX;
    drag.lastY = event.clientY;
    drag.ghost.style.transform = `translate(${event.clientX - drag.offsetX}px, ${event.clientY - drag.offsetY}px)`;
    placeholderMove(event.clientX, event.clientY);
  }

  function autoScroll() {
    if (!drag) return;
    const edge = 56;
    const y = drag.lastY;
    const box = drag.scroller ? drag.scroller.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    let step = 0;
    if (y < box.top + edge) step = -Math.ceil((box.top + edge - y) / 4);
    else if (y > box.bottom - edge) step = Math.ceil((y - (box.bottom - edge)) / 4);
    if (step) {
      if (drag.scroller) drag.scroller.scrollTop += step;
      else window.scrollBy(0, step);
      placeholderMove(drag.lastX, drag.lastY);
    }
    drag.frame = requestAnimationFrame(autoScroll);
  }

  function finish(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    const { item, ghost, startParent, startNext } = drag;
    cancelAnimationFrame(drag.frame);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", cancel);
    const target = item.getBoundingClientRect();
    ghost.style.transition = "transform 160ms ease, box-shadow 160ms ease";
    ghost.style.transform = `translate(${target.left}px, ${target.top}px)`;
    ghost.classList.remove("is-lifted");
    const moved = item.parentElement !== startParent || item.nextElementSibling !== startNext;
    const list = item.parentElement;
    const key = keyOf(item);
    drag = null;
    setTimeout(() => {
      ghost.remove();
      item.classList.remove("is-drag-placeholder", "is-compact-placeholder");
      document.body.classList.remove("is-sorting");
      if (moved) onDrop({ key, list, root });
    }, 170);
  }

  function cancel(event) {
    if (!drag || (event && event.pointerId !== drag.pointerId)) return;
    drag.startParent.insertBefore(drag.item, drag.startNext);
    finish(event);
  }

  root.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || drag) return;
    const handle = event.target.closest(handleSelector);
    if (!handle || !root.contains(handle)) return;
    const item = handle.closest(itemSelector);
    if (!item || !root.contains(item) || !item.parentElement?.matches(listSelector)) return;
    if (handle.closest(itemSelector) !== item) return;
    event.preventDefault();
    let rect = item.getBoundingClientRect();
    let ghost;
    let offsetX = event.clientX - rect.left;
    let offsetY = event.clientY - rect.top;
    if (makeGhost) {
      // Big cards get a small floating chip instead of a full copy.
      ghost = makeGhost(item);
      ghost.classList.add("drag-ghost", "is-lifted");
      (item.closest("dialog") || document.body).appendChild(ghost);
      const box = ghost.getBoundingClientRect();
      offsetX = Math.min(offsetX, 24);
      offsetY = box.height / 2;
      item.classList.add("is-drag-placeholder", "is-compact-placeholder");
      rect = { left: event.clientX - offsetX, top: event.clientY - offsetY };
    } else {
      ghost = item.cloneNode(true);
      ghost.classList.add("drag-ghost", "is-lifted");
      ghost.removeAttribute("id");
      ghost.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      (item.closest("dialog") || document.body).appendChild(ghost);
      item.classList.add("is-drag-placeholder");
    }
    ghost.style.transform = `translate(${rect.left}px, ${rect.top}px)`;
    document.body.classList.add("is-sorting");
    drag = {
      item,
      ghost,
      pointerId: event.pointerId,
      offsetX,
      offsetY,
      lastX: event.clientX,
      lastY: event.clientY,
      startParent: item.parentElement,
      startNext: item.nextElementSibling,
      scroller: scrollParentOf(item),
      frame: 0,
    };
    window.addEventListener("pointermove", onMove, { passive: false });
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", cancel);
    drag.frame = requestAnimationFrame(autoScroll);
  });
}
