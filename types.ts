
export interface Item {
  id: number;
  name: string;
  process: string;
  count: number;
  totalPoints: number;
}

export interface PredefinedItems {
  [itemName: string]: {
    [processName: string]: number[];
  };
}
