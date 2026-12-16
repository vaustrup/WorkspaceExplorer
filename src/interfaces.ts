import type { Raw } from 'vue';
import type { Model } from 'src/core/model';
export interface IDOIentry {
  description: string;
  filename: string;
  doi: string;
}

export interface IHEPdataResource {
  id: string;
  filename: string;
}

export interface IPatchInfo {
  name: string;
  values: Array<number | string>;
}

export interface IPatchsetInfo {
  path: string;
  description: string;
  // path of the workspace the patchset belongs to, if it was found
  workspace: string | null;
  labels: string[];
  patches: IPatchInfo[];
}

export interface IResourceContents {
  workspaces: { path: string }[];
  incomplete?: { path: string }[];
  patchsets: IPatchsetInfo[];
}

export interface IPyhfPatchset {
  metadata: { labels?: string[]; description?: string; [key: string]: unknown };
  version: string;
  patches: {
    metadata: { name: string; values?: number[] };
    patch: unknown[];
  }[];
}

export interface IPatchRequest {
  heading: string;
  title: string;
  labels: string[];
  patches: IPatchInfo[];
  background_label?: string;
  load: (names: string[], background: boolean) => void;
}

export interface IFitResults {
  bestfit: number[];
  uncertainty: number[];
  correlations: number[][];
  labels: string[];
}

export interface INPs {
  bestfit: number[];
  labels: string[];
}

export interface ITaskResults {
  ready: boolean;
  successful: boolean;
  value: IFitResults;
}

export interface IProcess {
  name: string;
  data: number[];
  modifiers: IModifier[];
}

export interface IModifier {
  name: string;
  data: null | INormSys | IHistoSys | number[];
  type: string;
}

export interface INormSys {
  hi: number;
  lo: number;
}

export interface IHistoSys {
  hi_data: number[];
  lo_data: number[];
}

export interface IChannel {
  name: string;
  samples: Array<IProcess>;
}

export interface IChannelState {
  name: string;
  samples: Array<IProcess>;
  _title: string;
  observations: number[];
  workspace_store: IWorkspaceState & IWorkspaceGetters;
}

export interface IChannelGetters {
  stacked_data: IStackedChannel;
  normalized_stacked_data: IStackedChannel;
  stacked_data_per_bin: IStackedChannelBinwise;
  stacked_data_per_bin_postfit: IStackedChannelBinwise;
  yield_of_process: (process_name: string, postfit: boolean) => number;
  title: string;
  modifier_names: string[];
  modifier_types: { [key: string]: { [key: string]: string } };
  modifier_yields: {
    [key: string]: { [key: string]: { [key: string]: number[] } };
  };
  expected_yields: (postfit: boolean) => { [sample: string]: number[] };
  fit_totals: number[];
  normfactor_names: string[];
  number_of_bins: number;
}

export interface IChannelActions {
  cleanup: () => void;
}

export interface IMeasurement {
  name: string;
  config: IConfig;
}

export interface IConfig {
  parameters: IParameter[];
  poi: string;
}

export interface IParameter {
  auxdata?: number[];
  name: string;
  inits?: number[];
  bounds?: number[][];
  fixed?: boolean;
  sigmas?: number[];
}

export interface IObservation {
  name: string;
  data: Array<number>;
}

export interface IWorkspace {
  channels: Array<IChannel>;
  measurements: Array<IMeasurement>;
  observations: Array<IObservation>;
}

export interface IWorkspaceState {
  workspace: IWorkspace;
  name: string;
  process_title_index: { [key: string]: string };
  channel_title_index: { [key: string]: string };
  process_color_index: { [key: string]: string };
  download_urls: { [key: string]: string };
  loading: boolean;
  fitresults: IFitResults;
  fitted: boolean;
  fitting: boolean;
  nps: IFitResults;
  result_id: string;
  channels: (IChannelState & IChannelGetters & IChannelActions)[];
  normfactors: { [key: string]: INormFactor };
}

export interface IWorkspaceGetters {
  process_names: string[];
  modifier_names: string[];
  normfactors: { [key: string]: INormFactor };
  model: Raw<Model>;
  number_of_processes: number;
}

export interface IWorkspaceActions {
  delete_workspace: void;
}

export interface IStackedProcess {
  name: string;
  low: number;
  high: number;
}

export interface IStackedChannel {
  name: string;
  processes: Array<IStackedProcess>;
}

export interface IStackedChannelBinwise {
  // we need:
  // { name: channel1,
  //   content: [
  //              bin 1
  //              [{name: process1, low: low1, high: high1},
  //               {name: process2, low: low2, high: high2},
  //                ...],
  //              bin 2
  //              [{name: process1, low: low1, high: high1},
  //               {name: process2, low: low2, high: high2},
  //                ...],
  //              ...
  //   ],
  //   data: data1,
  // }
  name: string;
  content: Array<Array<IStackedProcess>>;
  data: Array<number>;
}

export interface INormFactor {
  name: string;
  fixed: boolean;
  value: number;
}

export interface IUncertaintyPerSystematic {
  overall: number[];
  per_process: { [key: string]: number[] };
}

export interface IUncertaintyPerChannel {
  overall: number[];
  per_systematic: { [key: string]: IUncertaintyPerSystematic };
}

export interface IUncertaintySummary {
  [key: string]: IUncertaintyPerChannel;
}
