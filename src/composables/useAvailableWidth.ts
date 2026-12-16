import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue';

// the width of an element, kept while it is hidden (e.g. in a closed section)
export default function useAvailableWidth(
  element: Ref<HTMLElement | undefined>,
  initial: number
): Ref<number> {
  const width = ref(initial);
  const observer = new ResizeObserver(() => {
    width.value = element.value?.clientWidth || width.value;
  });
  onMounted(() => {
    if (element.value) {
      observer.observe(element.value);
    }
  });
  onBeforeUnmount(() => observer.disconnect());
  return width;
}
