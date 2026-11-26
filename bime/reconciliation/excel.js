  function xmlChildren(parent, tagName) {
    return Array.from(parent?.getElementsByTagNameNS("*", tagName) || []);
  }

  function xmlFirst(parent, tagName) {
    return parent?.getElementsByTagNameNS("*", tagName)?.[0] || null;
  }

  function parseXml(source, filename) {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.getElementsByTagName("parsererror").length) {
      throw new Error(`ساختار XML فایل اکسل در بخش ${filename} معتبر نیست.`);
    }
    return doc;
  }

  function zipPath(target) {
    const source = target.replace(/\\/g, "/");
    const raw = source.startsWith("/") ? source.slice(1) : source.startsWith("xl/") ? source : `xl/${source}`;
    const segments = [];
    for (const part of raw.split("/")) {
      if (part === "..") segments.pop();
      else if (part && part !== ".") segments.push(part);
    }
    return segments.join("/");
  }

  function cellColumnIndex(ref) {
    const label = String(ref || "").match(/^[A-Z]+/i)?.[0] || "";
    let index = 0;
    for (const letter of label.toUpperCase()) index = index * 26 + letter.charCodeAt(0) - 64;
    return index - 1;
  }

  async function readWorkbook(file) {
    if (!/\.xlsx$|\.xlsm$/i.test(file.name)) {
      throw new Error("فرمت فایل باید xlsx یا xlsm باشد. فایل قدیمی xls را ابتدا به xlsx تبدیل کنید.");
    }
    if (typeof JSZip === "undefined") throw new Error("کتابخانه خواندن اکسل بارگذاری نشده است.");

    let zip;
    try { zip = await JSZip.loadAsync(await file.arrayBuffer()); }
    catch (_) { throw new Error("فایل باز نشد. لطفاً مطمئن شوید فایل اکسل سالم و بدون رمز است."); }

    const workbookFile = zip.file("xl/workbook.xml");
    if (!workbookFile) throw new Error("ساختار فایل اکسل شناسایی نشد.");
    const workbook = parseXml(await workbookFile.async("string"), "workbook");

    const relationships = {};
    const relationshipFile = zip.file("xl/_rels/workbook.xml.rels");
    if (relationshipFile) {
      const relDoc = parseXml(await relationshipFile.async("string"), "relationships");
      for (const item of xmlChildren(relDoc, "Relationship")) {
        relationships[item.getAttribute("Id")] = item.getAttribute("Target");
      }
    }

    const sharedStrings = [];
    const sharedFile = zip.file("xl/sharedStrings.xml");
    if (sharedFile) {
      const stringDoc = parseXml(await sharedFile.async("string"), "sharedStrings");
      for (const entry of xmlChildren(stringDoc, "si")) {
        sharedStrings.push(xmlChildren(entry, "t").map((part) => part.textContent || "").join(""));
      }
    }

    const sheets = xmlChildren(workbook, "sheet");
    for (let index = 0; index < sheets.length; index++) {
      const sheet = sheets[index];
      const rId = sheet.getAttribute("r:id") || sheet.getAttributeNS("http://schemas.openxmlformats.org/officeDocument/2006/relationships", "id");
      const target = relationships[rId] || `worksheets/sheet${index + 1}.xml`;
      const worksheetFile = zip.file(zipPath(target));
      if (!worksheetFile) continue;
      const sheetDoc = parseXml(await worksheetFile.async("string"), "worksheet");
      const rows = [];
      for (const row of xmlChildren(sheetDoc, "row")) {
        const values = [];
        let sequentialIndex = 0;
        for (const cell of xmlChildren(row, "c")) {
          const referenceIndex = cellColumnIndex(cell.getAttribute("r"));
          const column = referenceIndex >= 0 ? referenceIndex : sequentialIndex;
          sequentialIndex = column + 1;
          const type = cell.getAttribute("t");
          const rawValue = xmlFirst(cell, "v")?.textContent;
          let value = "";
          if (type === "s") value = sharedStrings[Number(rawValue)] ?? "";
          else if (type === "inlineStr") value = xmlFirst(cell, "is")?.textContent ?? "";
          else if (type === "str" || type === "e") value = rawValue ?? "";
          else if (type === "b") value = rawValue === "1";
          else if (rawValue !== null && rawValue !== undefined && rawValue !== "") value = rawValue;
          values[column] = value;
        }
        rows[Number(row.getAttribute("r")) - 1] = values;
      }
      return Array.from(rows, r => r || []);
    }
    throw new Error("شیت قابل خواندن یافت نشد.");
  }

