/* Isolated legacy Excel reader and writer. No account session or network access. */
importScripts('../vendor/sheetjs-0.20.3.js');
self.onmessage = ({data}) => {
  try {
    if (XLSX.version !== '0.20.3') throw new Error('Unexpected spreadsheet library version.');
    if (data.action === 'read') {
      const bytes = new Uint8Array(data.buffer);
      if (bytes.length > 8*1024*1024 || !bytes.length) throw new Error('Choose a spreadsheet smaller than 8 MB.');
      if (!(bytes[0]===0xd0 && bytes[1]===0xcf && bytes[2]===0x11 && bytes[3]===0xe0)) throw new Error('This is not an Excel 97–2003 workbook. Save as .xlsx and retry.');
      const wb = XLSX.read(bytes,{type:'array',cellDates:false,cellFormula:false,cellHTML:false,cellStyles:false,sheetRows:10001});
      if (wb.SheetNames.length>25) throw new Error('Too many worksheets.');
      const sheets = wb.SheetNames.map(name=>{
        const sh=wb.Sheets[name], range=XLSX.utils.decode_range(sh['!ref']||'A1:A1');
        if(range.e.r>=10000 || range.e.c>=120) throw new Error('Worksheet exceeds the 10,000 row or 120 column limit.');
        const rows=XLSX.utils.sheet_to_json(sh,{header:1,raw:false,defval:'',blankrows:true,range:{s:{r:0,c:0},e:range.e}});
        return {name,rows};
      });
      self.postMessage({sheets});
    } else if (data.action === 'template') {
      const wb=XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb,XLSX.utils.aoa_to_sheet([['Name','LRN','Sex/Gender']]),'Learners');
      const output=XLSX.write(wb,{bookType:data.format==='xls'?'biff8':'xlsx',type:'array'});
      self.postMessage({buffer:output},[output]);
    } else if (data.action==='convert') {
      const wb=XLSX.read(new Uint8Array(data.buffer),{type:'array',cellFormula:false,cellHTML:false});
      const output=XLSX.write(wb,{bookType:'biff8',type:'array'});
      self.postMessage({buffer:output},[output]);
    } else throw new Error('Unsupported spreadsheet action.');
  } catch(e) { self.postMessage({error:String(e?.message||'Could not read spreadsheet.').slice(0,250)}); }
};
