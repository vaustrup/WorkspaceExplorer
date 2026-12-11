import { defineStore } from 'pinia';
import type { IPatchRequest } from 'src/interfaces';

export const usePatchStore = defineStore('patches', {
  state: () => ({
    requests: [] as IPatchRequest[],
    // requests answered since the queue was last empty, for the "1/3" counter
    answered: 0,
  }),
  getters: {
    position: (state) => state.answered + 1,
    total: (state) => state.answered + state.requests.length,
  },
  actions: {
    ask(request: IPatchRequest): void {
      this.requests.push(request);
    },
    answer(names: string[], background: boolean): void {
      const request = this.requests.shift();
      this.answered = this.requests.length > 0 ? this.answered + 1 : 0;
      if (request !== undefined && (names.length > 0 || background)) {
        request.load(names, background);
      }
    },
  },
});
