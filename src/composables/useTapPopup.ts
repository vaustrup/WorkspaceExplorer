import { onBeforeUnmount, ref } from 'vue';

export interface ITapPopup {
  // the last line is shown in bold
  lines: string[];
  style: Record<string, string>;
}

// touch screens have no hover: tapping shows the information in a pop-up
// instead (see TapPopup.vue), which closes on the next tap or scroll
export default function useTapPopup(on_close: () => void) {
  const popup = ref<ITapPopup | null>(null);

  // returns whether the pop-up is shown (mouse clicks are left alone)
  function show(event: PointerEvent, lines: string[]): boolean {
    if (event.pointerType === 'mouse') {
      return false;
    }
    const { clientX: x, clientY: y } = event;
    // on the side of the tap with more room
    const style: Record<string, string> =
      x > window.innerWidth / 2
        ? { right: `${window.innerWidth - x}px` }
        : { left: `${x}px` };
    if (y > window.innerHeight / 2) {
      style.bottom = `${window.innerHeight - y + 12}px`;
    } else {
      style.top = `${y + 12}px`;
    }
    close();
    popup.value = { lines, style };
    // added after this tap has finished
    setTimeout(() => {
      document.addEventListener('pointerdown', close, true);
      document.addEventListener('scroll', close, true);
    });
    return true;
  }

  function close(): void {
    document.removeEventListener('pointerdown', close, true);
    document.removeEventListener('scroll', close, true);
    if (popup.value) {
      popup.value = null;
      on_close();
    }
  }

  onBeforeUnmount(close);
  return { popup, show, close };
}
