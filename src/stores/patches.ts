import { defineStore } from 'pinia';
import type { IPatchRequest } from 'src/interfaces';

export const usePatchStore = defineStore('patches', {
  state: () => ({
    requests: [] as IPatchRequest[],
  }),
  actions: {
    ask(request: IPatchRequest): void {
      this.requests.push(request);
    },
    answer(names: string[], background: boolean): void {
      const request = this.requests.shift();
      if (request !== undefined && (names.length > 0 || background)) {
        request.load(names, background);
      }
    },
  },
});
