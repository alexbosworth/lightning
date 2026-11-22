const v0SpendMethod = 0;
const v1Bip86Method = 1;
const v1SpendMethod = 2;
const v1ScriptSpend = 3;

/** Determine a signing method for an input

  {
    input: {
      [root_hash]: <Taproot Root Hash Hex String>
      [witness_script]: <Witness Script Hex String>
    }
    is_taproot: <Input Spends Taproot Output Bool>
  }

  @returns
  {
    method: <Signing Method Number>
  }
*/
module.exports = ({input, is_taproot}) => {
  // Exit early when the input spends a SegWit v0 output
  if (!is_taproot) {
    return {method: v0SpendMethod};
  }

  // Exit early when no leaf script or script commitment is present
  if (!input.root_hash && !input.witness_script) {
    return {method: v1Bip86Method};
  }

  // Exit early when there is no leaf script, just a top level key spend
  if (!input.witness_script) {
    return {method: v1SpendMethod};
  }

  // Sign for a leaf script for a key that commits to the scripts root hash
  return {method: v1ScriptSpend};
};
