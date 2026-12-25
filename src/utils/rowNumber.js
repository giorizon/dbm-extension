// Running number for the first column of the Scoreboard Monitoring tables.
// The table also holds the "PAP n - ..." heading rows, which get no number; only the document
// rows are counted, so the column reads 1, 2, 3 ... in the order shown (same as the Excel export).
export const rowNumber = (items, index) => {
  let number = 0;
  for (let i = 0; i <= index; i++) {
    if (!items[i].isHeader) number++;
  }
  return number;
};
