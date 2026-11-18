type Without<First, Second> = {
  [Key in Exclude<keyof First, keyof Second>]?: never;
};

/** Allow either shape while forbidding keys exclusive to the other shape */
export type MergeExclusive<First extends object, Second extends object> =
  | (Without<First, Second> & Second)
  | (Without<Second, First> & First);
