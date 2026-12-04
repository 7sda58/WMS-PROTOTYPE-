/* =====================================================================
   DIGITAL STOCK SYSTEM - PHASE 01 PROTOTYPE - MOCK DATA ONLY
   ---------------------------------------------------------------------
   Everything in this file is invented sample data for the UI prototype.
   Field names, codes, location formats and numbers are PLACEHOLDERS.
   They are NOT a confirmed data structure and NOT official stock.
   Replace this file with real data adapters after Heil Trailer Asia
   provides Item Master, Ordered Delivery Plan, SL8 stock and process
   details. The rendering code (index.html) only reads window.MOCK.
   ===================================================================== */
/* REAL DATA (from Jed, 04-Dec-2026): item-master.json holds the SL8 item list
   (Item, Description, Unit, On Hand, Ordered) with duplicates removed (first row kept).
   Unit Cost is not loaded. The Location column in item-master.json is ASSUMED (made up)
   until the real location data is provided. */
window.ITEM_META = {"file": "Data.xlsx (SL8 item list)", "rowsInFile": 18658, "unique": 18524, "dupItems": 134, "dupExtraRows": 134, "exactDupRows": 11, "withStock": 2544, "onOrder": 305, "units": ["-", "BT", "BX", "CBM", "CN", "DM", "DZ", "EA", "FT", "GA", "JB", "KG", "KIT", "LB", "LI", "ME", "PA", "PAC", "PC", "PR", "QT", "REA", "RL", "SAC", "SET", "SH", "SQM", "TR"]};
window.ITEM_DUPS = [["003-3447", [80, 20], "BUSHING GROMMET 1/2 ID x 1\"OD x 5/8\"THK", "EA"], ["031-0135-007-T", [26, 0], "3/2 ROLLER VALVE'BRASS 1/8", "EA"], ["031-0185-010-T", [4, 2], "5/2 PUSH-PULL VALVE / AIR RETURN G1/8\"", "EA"], ["031-1670", [111, 5], "DRAIN V. 1/4\" HALD#N3613AZ CABLE 73.5\"LG", "EA"], ["036-0119-100-T", [143, 5], "U-BOLT 4\" PIPE/OD114.3mm ZINC LOCKNUT", "EA"], ["036-0123-T", [215, 5], "SPLICING SLEEVE AL FOR 1/4\" DIA CABLE", "EA"], ["036-0126-T", [65, 5], "RUBBER FOR U-BOLT", "ME"], ["036-0132-001-T", [332, 10], "CLIP. DRAIN HOSE 1 1/4\" AL.", "EA"], ["036-1329-207", [58, 10], "HOSE CLAMP 2.5\" SS 410", "EA"], ["036-1329-211", [137, 0], "HOSE CLAMP 4.5\" SS410", "EA"], ["036-1383", [259, 10], "SPLICING SLEEVE AL 4mm DIA CABLE (4mm)", "EA"], ["036-1541", [170, 30], "SEAL LEAD 0.4375\" SIZE (11MM)", "EA"], ["045-0106-401-T", [0, 5], "4\"SURESEAL  WHITE GASKET FDA #651S", "EA"], ["047-0103-T", [7, 6], "HEX. NUT 3/8\" FOR CLAMPING RING16\"#5009", "EA"], ["047-0123-T", [85, 5], "WIRE EYEBOLT SS.", "EA"], ["054-0121-014-T", [6, 5], "PUSH-IN FITTING STR.10mm TUBE x 1/8\"Thd.", "EA"], ["054-0130-003-T", [56, 2], "AIR SILENCER BRASS 1/4\" NPT.", "EA"], ["054-4696-005", [46, 10], "MALE CONNECTOR BRASS 1/4\"NPT-3/8\"T", "EA"], ["054-6973-250", [350, 100], "PLASTIC SPLIT-SIDE CONVOLUTED TUBE 1/4\"", "ME"], ["057-0116-T", [7, 5], "PLASTIC CLEAR HOSE 22mm. ID.( ME )", "ME"], ["057-0122-002-T", [26, 12], "2\"HOSE NCR DISCHARGE WATER SYNTHETIC RUB", "ME"], ["057-0137-T", [1050, 50], "CONDUIT CABLE BLACK EW-M20/P16 #83101056", "ME"], ["058-0180-004-T", [26, 2], "NIPPLE ALUM 1/2\" BSP THREAD ONE END", "EA"], ["058-6609-037", [76, 5], "FULL COUPLING AL. 3/8\" NPT", "EA"], ["067-0150-T", [140, 20], "MARKER DISC ASSEMBLY (STD HEIL)", "EA"], ["080-0127-T", [210, 5], "RUBBER BUMPER (NEOPRENE)(100 EA/PACK)", "EA"], ["097-0105-093-T", [223.3, 5], "GALV. STL PLASTIC COATING 3/32\"", "ME"], ["097-0105-125-T", [295, 10], "GALV.STL PLASTIC COATING 1/8\"", "ME"], ["108-0154-T", [66, 10], "GROUNDING BRASS STUD W/NUT & WASHER", "EA"], ["112-1166-T", [24, 2], "HOSE TUBE DOOR CAST ALUM 7\" DIA.", "EA"], ["115-0807-004", [9, 2], "FLOOD LIGHT BETTS SWIVEL#325007,W/SWITCH", "EA"], ["133-0123-003-T", [2, 2], "AIR SPRING#C-20901", "EA"], ["133-0123-011-T", [6, 6], "TRI-FUNCTIONAL BUSHING KIT AA250 A-31624", "EA"], ["158-0235-001-T", [15, 2], "PLUG BRASS M16x1.5", "EA"], ["212-0119-T", [12, 2], "REFLECTIVE STICKER RED/WHITE AT BUMPER", "EA"], ["212-0145-T", [33, 10], "DECAL \"TRAILER\" (THAI) 540X300", "EA"], ["212-0246-T", [72, 30], "PLATE CERTIFICATE TANK ALUM (เพลทวัดน้ำ)", "EA"], ["250-0163-001-T", [0, 2], "FRONT HANGER 113010", "EA"], ["253-0284", [63, 2], "EMERG.RELEASE LEVER BETTS # 35603SL", "EA"], ["257-0149-009-T", [0, 0], "RELAY EMERGENCY VALVE 971 002 040 0", "EA"], ["9006-0004-T", [0, 4], "ARM, TURQUE ARM PIN KIT MAGNUM #11-8320", "EA"], ["9043-0018-055-T", [450, 20], "BOLT M16-2.0x55 DIN 931 Class 10.9 Zinc", "EA"], ["9117-0017-T", [1062.6, 20], "CABLE SEAL SS304. 0.8 DIA.", "ME"], ["9122-0015-002-T", [6, 2], "BRAKE CHAMBER HEND,30/30 (98832-066)", "EA"], ["9141-0012-T", [9, 2], "CYLINDER SHORT ST SINGLE ACTING \"MW\"", "EA"], ["9141-0017-T", [1, 5], "CYLINDER AIR PNEUMAX#1321.63.330.01.X", "EA"], ["9148-0041-T", [18, 5], "CASTING BACK-UP LIGHT HOUSING", "EA"], ["9222-0018-T", [7932, 100], "SEALING TAG GALV.,STD. FOR WATER CALIBRA", "EA"], ["9222-0061-001-T", [36, 0], "DECAL \"GROUNDING\" (WHITE/BLACK LETTER)", "EA"], ["9222-0072-T", [62, 16], "DECAL CALIBRATION DATE FOR SERVICE-THAI", "EA"], ["9222-0078-T", [22, 5], "DECAL TRAILER PICTURE SIZE 8\"X16\"", "EA"], ["9289-0020-006-T", [102, 10], "FENDER PLASTIC,SPF,W 617 DUAL11R22.5", "EA"], ["9291-0014-T", [8, 2], "AIR SERVICE UNIT CAMOZZI #MC104-C-25", "EA"], ["9292-0029-001-T", [72, 20], "FITTING PUSH IN BULKHEAD METAL 6mm.", "EA"], ["9292-0029-003-T", [98, 10], "FITTING PUSH IN ELBOW METAL 1/8\"x6mm.T", "EA"], ["9292-0029-004-T", [54, 10], "FITTING PUSH IN ELBOW METAL 1/4\"x6mm.T", "EA"], ["9292-0029-006-T", [38, 10], "FITTING PUSH IN ELBOW METAL 3/8\"x6mm.T", "EA"], ["9292-0048-001-T", [37, 10], "FITTING PUSH IN SWI ELB SIRIT 1/4\"x10mmT", "EA"], ["9292-0048-002-T", [134, 10], "FITTING PUSH IN ELB ADJ SIRIT 1/4\"x12mmT", "EA"], ["9292-0048-003-T", [90, 10], "FITTING PUSH IN ELB ADJ SIRIT 3/8\"x10mmT", "EA"], ["9292-0048-004-T", [103, 5], "FITTING PUSH IN ELB ADJ SIRIT 3/8\"x12mmT", "EA"], ["9292-0048-007-T", [90, 2], "FITTING PUSH IN ELB ADJ SIRIT M16x12mmT", "EA"], ["9292-0048-014-T", [35, 2], "FITTING PUSH IN STR SIRIT M16x10mmT", "EA"], ["9292-0048-016-T", [16, 5], "FITTING PUSH IN STR SIRIT BRAS M22x12mmT", "EA"], ["9292-0048-017-T", [85, 5], "FITTING PUSH IN STR SIRIT BRAS M22x10mmT", "EA"], ["9292-0048-018-T", [19, 2], "FITTING PUSH IN STR SIRIT M22x18mmT", "EA"], ["9326-0043-002-T", [170, 10], "GASKET FLANGE 4\" VITON B", "EA"], ["9326-0046-002-T", [56, 10], "GASKET SUMP CIVACON TTMA VITON B", "EA"], ["9384-0003-001-T", [7.5, 1], "HINGE PIANO SS 2\"x1.5mm x1.22M W/HOLE", "EA"], ["9392-0046-T", [38, 0], "HOSE CLAMP 1\" SUS", "EA"], ["9489-0066-T", [95, 10], "LIGHT MARKER LED SOS#ECVML391Y2\"W/MBASE", "EA"], ["9489-0067-002-T", [66, 10], "LIGHT TAIL&STOP SOS#ECVR42STT4\"FLANG 24V", "EA"], ["9489-0068-002-T", [40, 10], "LIGHT TURN SOS #ECVR44TY 4\" FLANGE 24V", "EA"], ["9489-0069-002-T", [26, 10], "LIGHT BACKUP SOS#ECVR44B1W 4\" 24V FLANGE", "EA"], ["9489-0072-002-T", [0, 0], "LIGHT MARKER SOS #ECVML252Y 24V FLANGE", "EA"], ["9489-0121-T", [57, 2], "LIGHT LED LICENSE#LPL0800-1 10-30V", "EA"], ["9543-0008-T", [22, 0], "MUDGUARD PVC 24\"x20\"RED LOGO", "EA"], ["9545-0028-005-T", [70, 10], "MH COVER CIVACON-SSVN10131W49,C/W NV4000", "EA"], ["9562-0014-T", [920, 0], "M16x2.0 DIN 980 Class 10 Zinc Lock Nut", "EA"], ["9562-0060-T", [156, 100], "M14x2.0 DIN 980 Class 10 Zinc Lock Nut", "EA"], ["9574-0008-T", [27, 2], "GUARD BAR INTERLOCK CIVACON#10544M", "EA"], ["9598-0002-T", [9, 3], "PIVOT BOLT KIT #S-31623", "EA"], ["9671-0016-001-T", [6, 4], "RED REFLEX REFLECTORS TRIANGLE 150mm", "EA"], ["9671-0017-T", [90, 50], "CONSPICUITY MARKING TAPE-YELLOW ECE 104", "ME"], ["9671-0019-T", [133, 50], "CONSPICUITY MARKING TAPE-RED ECE 104", "ME"], ["9671-0021-001-T", [9, 8], "REFLECTOR, RED 32-KYIKC201R DIA. ∅80mm.", "EA"], ["9671-0021-T", [31, 6], "REFLECTOR, YELLOW 32-KYIKC201Y DIA.∅80mm", "EA"], ["9678-0005-T", [135, 5], "RUBBER STOPPER FOR HANRAIL PIPE 1 1/4\"", "EA"], ["9726-0056-T", [2, 2], "O-RING REPAIR KIT 891ORK", "EA"], ["9728-0038-001-T", [44, 10], "SENSOR PROBE DIXON 5W FT101-12,12\" W/HOU", "EA"], ["9728-0050-T", [0, 0], "SENSOR UTRASONIC BACK UP FOR TRUCK", "EA"], ["9737-0005-T", [120, 10], "SIGHT GLASS REPAIR KIT FOR 891BA(891BRK)", "EA"], ["9739-0001-T", [41, 5], "SPLICING SLEEVE AL FOR CABLE 4.5 MM", "EA"], ["9745-0011-T", [19, 2], "SPRING TENSION FOR HANDRAIL", "EA"], ["9757-0025-001-T", [0, 0], "PLATE SUPPORT , LIFT , MAGNUM 33-5220 LH", "EA"], ["9873-0007-T", [8, 2], "TIMER DELAY PNEU.\"CAMOZZI\" #338-035-CN06", "EA"], ["9880-0047-T", [15, 0], "TUBE HOSE 7\" x 0.06\" WALL x 6.1 ME AL.", "EA"], ["9941-0065-003-T", [53, 5], "VALVE INTERLOCK CIVACON #300 (INDIA)", "EA"], ["9941-0071-T", [29, 4], "3/2 PILOT OPR. SPRI 1/8\"CAMOZZI338-035NC", "EA"], ["9941-0098-T", [0, 0], "VALVE AIR INTERLOCK 6WAY EBW#88025603", "EA"], ["9941-0195-002-T", [11, 2], "VALVE REPAIR KIT ALFONS HAAR CPT.", "EA"], ["9941-0226-T", [0, 2], "VALVE 3/2 PUSH-PULL CAMOZZI #338-910 RED", "EA"], ["9941-0231-003-T", [16, 2], "V. 3/2 PILOT OPR.PORT3/8\" -ACT G1/8\"[NO]", "EA"], ["9941-0239-T", [3, 5], "VALVE, QUICK EXHAUST 1/8\" VSC 588-1/8", "EA"], ["9941-0259-003-T", [12, 2], "VALVE BALL BRASS 1/2\" BSPT JK BRAND", "EA"], ["9965-0009-T", [2090, 50], "FLAT WASHER M16 CLASS10 ZINC PLATED", "EA"], ["9965-0038-T", [1837, 100], "FLAT WASHER M14 CLASS10 ZINC PLATED", "EA"], ["9968-0019-T", [0, 0], "WIRE,WELD,ALUM,ER-5356 TIG ROD3.2 ESAB", "KG"], ["9968-0059-T", [7, 14], "WIRE,WELD,ALUM,SMT-5356A MIG 1.2 HYUNDAI", "KG"], ["ESP0001", [1342, 5], "153501005  TIP 1.2 MM. (ID. 1.4 mm #17)", "EA"], ["FAC0007", [26, 5], "PAINT BRUSH 2\" NEOTECH BRAND", "EA"], ["FAC0008", [0, 0], "PAINT BRUSH 4\" NEOTECHBRAND", "EA"], ["FAC0014", [58, 5], "PEN PERMANENT MARKER 2 HEAD #HORSE  BLUE", "EA"], ["FAC0018", [100, 0], "WIRE TAPE BLACK \"3M\" BRAND", "EA"], ["FAC0117", [18, 1], "SUPER GLUE", "EA"], ["FAC0120", [52, 10], "HEAD COVER ELASTIC CLOTH #CREAM,BROWN", "EA"], ["FAC0124", [16, 1], "RUBBER GLOVE SIZE L (50 PAIR/BX)", "BX"], ["FAC0304", [34, 5], "MASKING TAPE 2\"3M#2214", "RL"], ["FAC0333", [2, 3], "100 X 1R X 16 twist knot brush stainless", "EA"], ["FAC0334", [162, 10], "ALUMINA CERAMIC CUPS #7", "EA"], ["FAC0398", [2691, 100], "CABLE TIE SIZE 20-21 1/16\" x W8-8.8mm BK", "EA"], ["FAC0465", [18919, 100], "CABLE TIE REMOVE SIZ11-12\" W4.5-4.8mm BK", "EA"], ["FAC0516", [18, 20], "SAW BLADES \"MAKITA\" NO.23 P/N 792148-9", "EA"], ["FAC0625", [140, 20], "GREEN CORP CUT-OFF WHEEL 4\" FOR SS", "EA"], ["FAC0712", [4, 3], "LUBRICATE WD-40 SMART STRAW SPRAY 2 WAY", "EA"], ["FAC0789", [84, 5], "3M#14437ใบเจียรSUS 4\"(100x3x16mm)", "EA"], ["FAC0790", [46, 2], "3M#14446ใบเจียร์SUS 7\"(180x4x22.23mm)", "EA"], ["FAC1092", [4, 1], "QUIK EPOXY STEEL", "EA"], ["FST-0291", [302, 100], "M6 WASHER SS", "EA"], ["FST-0377", [28, 20], "3/8\" HH BOLT x 5-1/2\" ALL THREAD SS", "EA"], ["MLC0004", [105, 5], "050622 NOZZLE 16 MM SPOOLMATIC & XR", "EA"], ["SUNDRY-SERVICE", [0, 0], "SUNDRY SERVICE FOR SPECIAL JOB", "EA"], ["WLC1009", [54, 12], "TUNGSTEN 3.2 MM (RED)", "EA"], ["WLC1010", [57, 12], "TUNGSTEN ELECTRODE 3.2 MM. (GREEN)", "EA"]];
window.MOCK = {
  meta: { date: "Fri 04 Dec 2026", shortDate: "04-Dec-2026", shift: "Day shift", site: "Heil Trailer Asia - Main Warehouse" },

  dashboard: {
    tiles: [
      { k: "Today's Incoming PO", v: "6", sub: "14 item lines", tone: "blue" },
      { k: "Pending Receiving", v: "9", sub: "lines not yet received", tone: "amber" },
      { k: "Waiting for Put-away", v: "7", sub: "oldest 3h 10m", tone: "amber" },
      { k: "Completed Put-away", v: "18", sub: "today", tone: "green" },
      { k: "Pending Issuing", v: "4", sub: "material requests", tone: "amber" },
      { k: "Completed Issuing", v: "11", sub: "today", tone: "green" },
      { k: "Pending SL8 Posting", v: "8", sub: "3 older than 24h", tone: "red" },
      { k: "Inventory Qty Accuracy", v: "96.4%", sub: "last cycle count", tone: "navy" },
      { k: "Location Accuracy", v: "93.1%", sub: "last verification", tone: "navy" }
    ],
    progress: [
      { k: "Receiving", done: 5, total: 14, unit: "lines" },
      { k: "Label printing", done: 9, total: 14, unit: "lines" },
      { k: "Put-away", done: 18, total: 25, unit: "pallets/boxes" },
      { k: "Issuing", done: 11, total: 15, unit: "requests" },
      { k: "SL8 posting", done: 26, total: 34, unit: "transactions" },
      { k: "Cycle count", done: 40, total: 60, unit: "locations" }
    ],
    hourly: [
      { h: "07", rcv: 0, put: 0, iss: 2 }, { h: "08", rcv: 2, put: 1, iss: 3 }, { h: "09", rcv: 3, put: 4, iss: 2 },
      { h: "10", rcv: 1, put: 5, iss: 1 }, { h: "11", rcv: 2, put: 3, iss: 2 }, { h: "12", rcv: 0, put: 1, iss: 0 },
      { h: "13", rcv: 1, put: 2, iss: 1 }, { h: "14", rcv: 0, put: 2, iss: 0 }
    ],
    activities: [
      { t: "14:12", mod: "Receiving", text: "PO 4500012871 line 20 received, 40 EA", user: "Somchai K.", st: "Done" },
      { t: "14:05", mod: "Put-away", text: "054-0130-002-T put away at A-02-03 (matches plan)", user: "Anan P.", st: "Done" },
      { t: "13:58", mod: "Put-away", text: "9874-0037-001-T scanned at B-01-04, planned B-01-02", user: "Anan P.", st: "Mismatch" },
      { t: "13:40", mod: "Issuing", text: "MR-2612-0418 picked, 6 lines to Assembly Line 2", user: "Niran S.", st: "Done" },
      { t: "13:22", mod: "SL8", text: "Receiving posting RCV-261204-004 keyed in SL8", user: "Pim W.", st: "Done" },
      { t: "13:10", mod: "Inventory", text: "Cycle count zone C finished, 2 variances", user: "Kittipong R.", st: "Review" },
      { t: "12:47", mod: "Receiving", text: "PO 4500012869 short delivery, 80 of 100 EA", user: "Somchai K.", st: "Short" },
      { t: "11:30", mod: "Data", text: "Ordered Delivery Plan for 05-Dec imported (18 rows)", user: "Pim W.", st: "Done" }
    ]
  },

  /* Placeholder fields only - real Ordered Delivery Plan columns pending */
  /* REAL DATA: Ordered Delivery Plan, sheet "แผนรับเข้า" of Data.xlsx (04-Dec-2026). loc = assumed location from Item Master. */
  incomingPlan: [
    {"po": "26902607", "line": 1, "item": "FAC1161", "desc": "Plastic Tiger for painting 4m x 150m", "ordered": 2, "uom": "RL", "vendor": "1046", "supplier": "PHA-IN ROD PUANG", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "A-03-03", "inMaster": true, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902590", "line": 1, "item": "9326-0152-001-T", "desc": "GUSSET SQUARE PUMP 3\" INLET VITON B", "ordered": 1, "uom": "EA", "vendor": "2808", "supplier": "A.T. PART ENGINEERING CO.,LTD.", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "ส่ง  EMS", "actual": "", "rqty": 0, "ruom": "", "plan": 1, "received": 0, "loc": "C-08-04", "inMaster": true, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902590", "line": 2, "item": "9326-0152-002-T", "desc": "GUSSET SQUARE PUMP 3\" OUTLET VITON B", "ordered": 1, "uom": "EA", "vendor": "2808", "supplier": "A.T. PART ENGINEERING CO.,LTD.", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "ส่ง  EMS", "actual": "", "rqty": 0, "ruom": "", "plan": 1, "received": 0, "loc": "B-06-03", "inMaster": true, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 1, "item": "", "desc": "สีขาวทาเหล็ก", "ordered": 1, "uom": "GA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 1, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 2, "item": "", "desc": "ดอกสว่าน 3 mm", "ordered": 2, "uom": "EA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 3, "item": "", "desc": "ดอกสว่าน 5 mm", "ordered": 2, "uom": "EA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 4, "item": "", "desc": "ดอกสว่าน 8 mm", "ordered": 2, "uom": "EA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 5, "item": "", "desc": "ดอกสว่าน 10 mm", "ordered": 2, "uom": "EA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902583", "line": 6, "item": "", "desc": "ดอกสว่าน 12 mm", "ordered": 2, "uom": "EA", "vendor": "2838", "supplier": "J.S.P.HARDWARE LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "", "inMaster": false, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902524", "line": 1, "item": "9392-0047-001-T", "desc": "HOSE SS FLEXIBLE 3\"SS FLANGE TTMA", "ordered": 2, "uom": "EA", "vendor": "1191", "supplier": "TOZEN INDUSTRIAL CO.,LTD.", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "C-07-05", "inMaster": true, "cat": "-", "st": "Pending", "src": "Data.xlsx"},
    {"po": "26902458", "line": 2, "item": "070-0127-T", "desc": "HANDLE LOCKABLE ASS'Y NON PRESSURE MANHO", "ordered": 2, "uom": "EA", "vendor": "1047", "supplier": "CHAT MACHINE WORK LIMITED PARTNERSHIP", "due": "04-Dec-2026", "promise": "04-Dec-2026", "remark": "", "actual": "", "rqty": 0, "ruom": "", "plan": 2, "received": 0, "loc": "A-09-01", "inMaster": true, "cat": "-", "st": "Pending", "src": "Data.xlsx"}
  ],

  documentChecklist: [
    { k: "Delivery note / invoice received", st: "ok" },
    { k: "PO number matches delivery note", st: "ok" },
    { k: "Item numbers match PO lines", st: "ok" },
    { k: "Quantity counted against delivery note", st: "warn", note: "Line 30 not counted yet" },
    { k: "Certificate / test report (if required)", st: "na" },
    { k: "Packaging and visual condition checked", st: "ok" }
  ],

  receivingHistory: [
    { date: "04-Dec 12:47", po: "4500012869", item: "FST-0291", qty: "80 / 100", uom: "EA", by: "Somchai K.", label: "Printed", sl8: "Pending", st: "Short" },
    { date: "04-Dec 10:22", po: "4500012874", item: "9874-0037-001-T", qty: "12 / 12", uom: "EA", by: "Somchai K.", label: "Printed", sl8: "Pending", st: "Received" },
    { date: "04-Dec 09:15", po: "4500012869", item: "036-0127-001-T", qty: "100 / 100", uom: "EA", by: "Wichai T.", label: "Printed", sl8: "Completed", st: "Received" },
    { date: "04-Dec 08:51", po: "4500012871", item: "9291-0014-T", qty: "40 / 40", uom: "EA", by: "Wichai T.", label: "Printed", sl8: "Completed", st: "Received" },
    { date: "04-Dec 08:44", po: "4500012871", item: "054-0130-002-T", qty: "60 / 60", uom: "EA", by: "Wichai T.", label: "Reprinted", sl8: "Completed", st: "Received" },
    { date: "03-Dec 15:30", po: "4500012850", item: "108-0163-002-T", qty: "50 / 50", uom: "EA", by: "Somchai K.", label: "Printed", sl8: "Completed", st: "Received" },
    { date: "03-Dec 14:02", po: "4500012848", item: "211-0254-T", qty: "8 / 10", uom: "EA", by: "Somchai K.", label: "Printed", sl8: "Pending", st: "Short" }
  ],

  waitingPutaway: [
    { label: "PKG-261204-2869-10-01", item: "FST-0291", desc: "M6 WASHER SS", po: "4500012869", qty: 80, uom: "EA", plan: "C-01-02", since: "12:47", age: "1h 25m" },
    { label: "PKG-261204-2874-10-01", item: "9874-0037-001-T", desc: "TIRE, WESTLAKE, 11R22.5", po: "4500012874", qty: 12, uom: "EA", plan: "B-01-02", since: "10:22", age: "3h 50m" },
    { label: "PKG-261204-2869-10-02", item: "036-0127-001-T", desc: "CLIP AL 3/4\" O.D. TUBE", po: "4500012869", qty: 60, uom: "EA", plan: "C-01-03", since: "09:15", age: "4h 57m" },
    { label: "PKG-261204-2871-10-01", item: "9291-0014-T", desc: "AIR SERVICE UNIT CAMOZZI #MC104-C-25", po: "4500012871", qty: 20, uom: "EA", plan: "A-02-05", since: "08:51", age: "5h 21m" },
    { label: "PKG-261203-2850-10-01", item: "108-0163-002-T", desc: "PLT,CONNECTOR FEMALE 2WAY(WATERPROOF)KIT", po: "4500012850", qty: 50, uom: "EA", plan: "E-01-01", since: "03-Dec 15:30", age: "22h" },
    { label: "PKG-261203-2848-10-01", item: "211-0254-T", desc: "PIN ASSY T-STYLE W/RING", po: "4500012848", qty: 8, uom: "EA", plan: "D-02-04", since: "03-Dec 14:02", age: "24h" },
    { label: "PKG-261203-2845-10-01", item: "9333-0003-T", desc: "GROMMET FOR CROSSMEMBER OD57xID37xTHK10", po: "4500012845", qty: 40, uom: "EA", plan: "E-03-02", since: "03-Dec 11:10", age: "27h" }
  ],

  putawayScan: {
    match:    { label: "PKG-261204-2828-10-01", item: "9874-0037-001-T", desc: "TIRE, WESTLAKE, 11R22.5", qty: 12, uom: "EA", plan: "B-01-02", actual: "B-01-02" },
    mismatch: { label: "PKG-261204-2828-10-01", item: "9874-0037-001-T", desc: "TIRE, WESTLAKE, 11R22.5", qty: 12, uom: "EA", plan: "B-01-02", actual: "B-01-04" }
  },

  locationVerification: [
    { loc: "A-02-03", item: "054-0130-002-T", sys: "A-02-03", scan: "A-02-03", by: "Anan P.", time: "14:05", st: "Match" },
    { loc: "B-01-04", item: "9874-0037-001-T", sys: "B-01-02", scan: "B-01-04", by: "Anan P.", time: "13:58", st: "Mismatch" },
    { loc: "C-01-03", item: "036-0127-001-T", sys: "C-01-03", scan: "C-01-03", by: "Anan P.", time: "13:30", st: "Match" },
    { loc: "A-02-05", item: "9291-0014-T", sys: "A-02-05", scan: "A-02-05", by: "Wichai T.", time: "11:12", st: "Match" },
    { loc: "D-02-01", item: "9141-0017-T", sys: "D-02-01", scan: "-", by: "-", time: "-", st: "Not verified" },
    { loc: "E-01-03", item: "9671-0019-T", sys: "E-01-03", scan: "E-01-05", by: "Kittipong R.", time: "09:40", st: "Mismatch" }
  ],

  relocations: [
    { ref: "REL-261204-003", item: "9671-0019-T", from: "E-01-05", to: "E-01-03", qty: 30, uom: "ME", reason: "Found in wrong bin", by: "Kittipong R.", sl8: "Pending", st: "Done" },
    { ref: "REL-261204-002", item: "9968-0021-001-T", from: "Y-02-00", to: "Y-03-00", qty: 20, uom: "KG", reason: "Space consolidation", by: "Anan P.", sl8: "Completed", st: "Done" },
    { ref: "REL-261204-001", item: "057-0137-T", from: "A-03-01", to: "A-03-02", qty: 60, uom: "ME", reason: "Bin damaged", by: "Anan P.", sl8: "Completed", st: "Done" },
    { ref: "REL-261203-007", item: "9874-0037-001-T", from: "B-01-04", to: "B-01-02", qty: 12, uom: "EA", reason: "Return to planned location", by: "-", sl8: "-", st: "Requested" }
  ],

  storageHistory: [
    { time: "04-Dec 14:05", type: "Put-away", item: "054-0130-002-T", qty: "60 EA", from: "Receiving dock", to: "A-02-03", by: "Anan P.", check: "Match" },
    { time: "04-Dec 13:58", type: "Put-away", item: "9874-0037-001-T", qty: "12 EA", from: "Receiving dock", to: "B-01-04", by: "Anan P.", check: "Mismatch" },
    { time: "04-Dec 13:30", type: "Put-away", item: "036-0127-001-T", qty: "40 EA", from: "Receiving dock", to: "C-01-03", by: "Anan P.", check: "Match" },
    { time: "04-Dec 11:45", type: "Relocation", item: "9671-0019-T", qty: "30 ME", from: "E-01-05", to: "E-01-03", by: "Kittipong R.", check: "Match" },
    { time: "04-Dec 10:02", type: "Relocation", item: "9968-0021-001-T", qty: "20 KG", from: "Y-02-00", to: "Y-03-00", by: "Anan P.", check: "Match" },
    { time: "04-Dec 09:20", type: "Put-away", item: "9291-0014-T", qty: "20 EA", from: "Receiving dock", to: "A-02-05", by: "Wichai T.", check: "Match" }
  ],

  materialRequests: [
    { mr: "MR-2612-0421", dept: "Assembly Line 1", req: "Prasert N.", date: "04-Dec 13:50", lines: 5, need: "15:00", st: "Pending" },
    { mr: "MR-2612-0420", dept: "Welding Shop", req: "Chaiwat L.", date: "04-Dec 13:15", lines: 3, need: "14:30", st: "Picking" },
    { mr: "MR-2612-0419", dept: "Paint Shop", req: "Orawan J.", date: "04-Dec 12:40", lines: 2, need: "16:00", st: "Pending" },
    { mr: "MR-2612-0418", dept: "Assembly Line 2", req: "Sakda M.", date: "04-Dec 11:05", lines: 6, need: "13:30", st: "Issued" },
    { mr: "MR-2612-0417", dept: "Maintenance", req: "Boonmee T.", date: "04-Dec 09:30", lines: 1, need: "10:00", st: "Issued" },
    { mr: "MR-2612-0416", dept: "Assembly Line 1", req: "Prasert N.", date: "04-Dec 08:10", lines: 4, need: "09:00", st: "Pending" }
  ],

  pickingList: {
    mr: "MR-2612-0420", dept: "Welding Shop", req: "Chaiwat L.", need: "14:30", job: "Trailer build TB-26-118",
    lines: [
      { item: "RAA-0320", desc: "6.0mm x 2070mm x 6077mm AL 5182 H111", loc: "Y-01-00", req: 6, iss: 6, uom: "EA", itemOk: true, qrOk: true },
      { item: "9968-0021-001-T", desc: "WIRE,WELD,ALUM,ER-5356 MIG 1.6 ESAB", loc: "Y-03-00", req: 8, iss: 8, uom: "KG", itemOk: true, qrOk: true },
      { item: "211-0254-T", desc: "PIN ASSY T-STYLE W/RING", loc: "D-02-04", req: 2, iss: 1, uom: "EA", itemOk: true, qrOk: false }
    ]
  },

  itemSearch: [
    { item: "211-0254-T", desc: "PIN ASSY T-STYLE W/RING", uom: "EA", loc: "D-02-04", phys: 14, sl8: 16, label: "PKG-261128-2844-10-01" },
    { item: "211-0254-T", desc: "PIN ASSY T-STYLE W/RING", uom: "EA", loc: "Receiving dock", phys: 8, sl8: "-", label: "PKG-261203-2897-10-01" }
  ],

  issuingHistory: [
    { time: "04-Dec 13:40", mr: "MR-2612-0418", dept: "Assembly Line 2", lines: "6 / 6", by: "Niran S.", verify: "All QR verified", sl8: "Pending", st: "Issued" },
    { time: "04-Dec 10:05", mr: "MR-2612-0417", dept: "Maintenance", lines: "1 / 1", by: "Niran S.", verify: "All QR verified", sl8: "Completed", st: "Issued" },
    { time: "03-Dec 16:20", mr: "MR-2612-0415", dept: "Paint Shop", lines: "3 / 3", by: "Niran S.", verify: "All QR verified", sl8: "Completed", st: "Issued" },
    { time: "03-Dec 14:45", mr: "MR-2612-0412", dept: "Assembly Line 1", lines: "4 / 5", by: "Jaroen P.", verify: "1 manual override", sl8: "Pending", st: "Partial" }
  ],

  inventory: [
    { item: "054-0130-002-T", desc: "AIR SILENCER BRASS 1/8\" NPT", uom: "EA", phys: 75, sl8: 75, ploc: "A-02-03", sloc: "A-02-03", st: "Verified" },
    { item: "9291-0014-T", desc: "AIR SERVICE UNIT CAMOZZI #MC104-C-25", uom: "EA", phys: 4, sl8: 8, ploc: "A-02-05", sloc: "A-02-05", st: "Variance" },
    { item: "057-0137-T", desc: "CONDUIT CABLE BLACK EW-M20/P16 #83101056", uom: "ME", phys: 1050, sl8: 1050, ploc: "A-03-02", sloc: "A-03-01", st: "Location mismatch" },
    { item: "FST-0291", desc: "M6 WASHER SS", uom: "EA", phys: 302, sl8: 302, ploc: "C-01-02", sloc: "C-01-02", st: "Verified" },
    { item: "036-0127-001-T", desc: "CLIP AL 3/4\" O.D. TUBE", uom: "EA", phys: 1374, sl8: 1376, ploc: "C-01-03", sloc: "C-01-03", st: "Variance" },
    { item: "9874-0037-001-T", desc: "TIRE, WESTLAKE, 11R22.5", uom: "EA", phys: 4, sl8: 4, ploc: "B-01-04", sloc: "B-01-02", st: "Location mismatch" },
    { item: "311-1183", desc: "CORNER CASTING CHANNEL STYLE GUARD ASS'Y", uom: "EA", phys: 58, sl8: 58, ploc: "B-01-06", sloc: "B-01-06", st: "Verified" },
    { item: "9141-0017-T", desc: "CYLINDER AIR PNEUMAX#1321.63.330.01.X", uom: "EA", phys: null, sl8: 1, ploc: "-", sloc: "D-02-01", st: "Not counted" },
    { item: "211-0254-T", desc: "PIN ASSY T-STYLE W/RING", uom: "EA", phys: 9, sl8: 11, ploc: "D-02-04", sloc: "D-02-04", st: "Variance" },
    { item: "108-0163-002-T", desc: "PLT,CONNECTOR FEMALE 2WAY(WATERPROOF)KIT", uom: "EA", phys: 18, sl8: 18, ploc: "E-01-01", sloc: "E-01-01", st: "Verified" },
    { item: "9671-0019-T", desc: "CONSPICUITY MARKING TAPE-RED ECE 104", uom: "ME", phys: 133, sl8: 133, ploc: "E-01-03", sloc: "E-01-03", st: "Verified" },
    { item: "RAA-0320", desc: "6.0mm x 2070mm x 6077mm AL 5182 H111", uom: "EA", phys: 44.872000000000014, sl8: 46.872, ploc: "Y-01-00", sloc: "Y-01-00", st: "Variance" }
  ],

  cycleCounts: [
    { ref: "CC-261204-C", date: "04-Dec", zone: "Zone C", locs: 18, items: 22, qtyAcc: "95.5%", locAcc: "100%", by: "Kittipong R.", st: "Review" },
    { ref: "CC-261203-B", date: "03-Dec", zone: "Zone B", locs: 14, items: 16, qtyAcc: "100%", locAcc: "87.5%", by: "Kittipong R.", st: "Closed" },
    { ref: "CC-261202-A", date: "02-Dec", zone: "Zone A", locs: 20, items: 25, qtyAcc: "96.0%", locAcc: "92.0%", by: "Anan P.", st: "Closed" },
    { ref: "CC-261201-E", date: "01-Dec", zone: "Zone E", locs: 12, items: 15, qtyAcc: "93.3%", locAcc: "93.3%", by: "Anan P.", st: "Closed" }
  ],

  /* Dataset definitions are display placeholders, not the final schema */
  datasets: [
    { id: "item", name: "Item Master", source: "Excel from Engineering / SL8 export", records: 2184, updated: "02-Dec-2026 16:40", ok: 2161, warn: 19, err: 4,
      cols: ["Item Number", "Item Description", "UOM", "Location", "Category"],
      rows: [["054-0130-002-T", "AIR SILENCER BRASS 1/8\" NPT", "PCS", "A-02-03", "Brake"], ["9291-0014-T", "AIR SERVICE UNIT CAMOZZI #MC104-C-25", "PCS", "A-02-05", "Brake"], ["FST-0291", "M6 WASHER SS", "BOX", "C-01-02", "Fastener"], ["9874-0037-001-T", "TIRE, WESTLAKE, 11R22.5", "SET", "B-01-02", "Axle"], ["9141-0017-T", "CYLINDER AIR PNEUMAX#1321.63.330.01.X", "PCS", "", "Structure"], ["RAA-0320", "6.0mm x 2070mm x 6077mm AL 5182 H111", "SHT", "Y-01-00", "Raw material"]],
      issues: ["4 rows missing UOM", "19 rows missing Location", "Duplicate Item Number: 9671-0019-T (2 rows)"] },
    { id: "loc", name: "Location Master", source: "Warehouse layout file", records: 486, updated: "28-Nov-2026 10:15", ok: 480, warn: 6, err: 0,
      cols: ["Location", "Zone", "Rack", "Level", "Type"],
      rows: [["A-02-03", "A", "02", "03", "Shelf"], ["A-02-05", "A", "02", "05", "Shelf"], ["B-01-02", "B", "01", "02", "Pallet rack"], ["C-01-02", "C", "01", "02", "Bin"], ["Y-01-00", "Y", "01", "00", "Yard"]],
      issues: ["6 locations have no type assigned", "Location format is a placeholder until the real format is confirmed"] },
    { id: "plan", name: "Ordered Delivery Plan", source: "Purchasing (daily, 1 day ahead)", records: 18, updated: "04-Dec-2026 11:30", ok: 17, warn: 1, err: 0,
      cols: ["PO Number", "Item Number", "Item Description", "Ordered Qty", "Delivery Qty", "Delivery Date", "Supplier"],
      rows: [["4500012890", "054-0130-002-T", "AIR SILENCER BRASS 1/8\" NPT", "80", "80", "05-Dec-2026", "Siam Brake Systems"], ["4500012890", "057-0137-T", "CONDUIT CABLE BLACK EW-M20/P16 #83101056", "200", "100", "05-Dec-2026", "Siam Brake Systems"], ["4500012891", "311-1183", "CORNER CASTING CHANNEL STYLE GUARD ASS'Y", "24", "24", "05-Dec-2026", "Eastern Axle Parts"], ["4500012893", "108-0163-002-T", "LED tail lamp 24 V", "60", "60", "05-Dec-2026", "Lumitec Auto Electric"]],
      issues: ["1 row: Delivery Qty is less than Ordered Qty (partial delivery)"] },
    { id: "sl8", name: "SL8 Stock Data", source: "SL8 report export (manual)", records: 1976, updated: "04-Dec-2026 07:00", ok: 1976, warn: 0, err: 0,
      cols: ["Item Number", "Location", "On-hand Qty", "UOM", "Snapshot Time"],
      rows: [["054-0130-002-T", "A-02-03", "142", "PCS", "04-Dec 07:00"], ["9291-0014-T", "A-02-05", "90", "PCS", "04-Dec 07:00"], ["057-0137-T", "A-03-01", "240", "PCS", "04-Dec 07:00"], ["9874-0037-001-T", "B-01-02", "36", "SET", "04-Dec 07:00"]],
      issues: [] },
    { id: "mr", name: "Material Request Data", source: "Production request form", records: 64, updated: "04-Dec-2026 13:50", ok: 62, warn: 2, err: 0,
      cols: ["MR Number", "Department", "Item Number", "Requested Qty", "Need Time"],
      rows: [["MR-2612-0421", "Assembly Line 1", "311-1183", "8", "15:00"], ["MR-2612-0421", "Assembly Line 1", "FST-0291", "4", "15:00"], ["MR-2612-0420", "Welding Shop", "RAA-0320", "6", "14:30"]],
      issues: ["2 rows reference items not in Item Master"] }
  ],

  importHistory: [
    { time: "04-Dec 13:50", ds: "Material Request Data", file: "MR_20261204_1350.xlsx", fmt: "Excel", rows: 5, res: "2 warnings", by: "Pim W." },
    { time: "04-Dec 11:30", ds: "Ordered Delivery Plan", file: "DeliveryPlan_20261205.xlsx", fmt: "Excel", rows: 18, res: "1 warning", by: "Pim W." },
    { time: "04-Dec 07:05", ds: "SL8 Stock Data", file: "SL8_OnHand_20261204.csv", fmt: "CSV", rows: 1976, res: "Valid", by: "Pim W." },
    { time: "03-Dec 11:20", ds: "Ordered Delivery Plan", file: "DeliveryPlan_20261204.xlsx", fmt: "Excel", rows: 14, res: "Valid", by: "Pim W." },
    { time: "02-Dec 16:40", ds: "Item Master", file: "ItemMaster_v3.xlsx", fmt: "Excel", rows: 2184, res: "4 errors", by: "Jed" },
    { time: "28-Nov 10:15", ds: "Location Master", file: "Locations_Layout.csv", fmt: "CSV", rows: 486, res: "6 warnings", by: "Jed" }
  ],

  sl8Postings: [
    { type: "Receiving", ref: "RCV-261204-006", src: "PO 4500012869 / L10", item: "FST-0291", qty: "80 EA", sl8doc: "", by: "", updated: "04-Dec 12:47", age: "1h", st: "Pending" },
    { type: "Receiving", ref: "RCV-261204-005", src: "PO 4500012874 / L10", item: "9874-0037-001-T", qty: "12 EA", sl8doc: "", by: "", updated: "04-Dec 10:22", age: "4h", st: "Pending" },
    { type: "Receiving", ref: "RCV-261204-004", src: "PO 4500012869 / L20", item: "036-0127-001-T", qty: "100 EA", sl8doc: "SL-R-889201", by: "Pim W.", updated: "04-Dec 13:22", age: "", st: "Completed" },
    { type: "Receiving", ref: "RCV-261203-011", src: "PO 4500012848 / L20", item: "211-0254-T", qty: "8 EA", sl8doc: "", by: "", updated: "03-Dec 14:02", age: "24h", st: "Overdue" },
    { type: "Relocation", ref: "REL-261204-003", src: "E-01-05 to E-01-03", item: "9671-0019-T", qty: "30 ME", sl8doc: "", by: "", updated: "04-Dec 11:45", age: "2h", st: "Pending" },
    { type: "Relocation", ref: "REL-261204-002", src: "Y-02-00 to Y-03-00", item: "9968-0021-001-T", qty: "20 KG", sl8doc: "SL-T-441870", by: "Pim W.", updated: "04-Dec 10:40", age: "", st: "Completed" },
    { type: "Relocation", ref: "REL-261202-004", src: "C-02-01 to C-01-04", item: "003-0121-005-T", qty: "15 EA", sl8doc: "", by: "", updated: "02-Dec 15:10", age: "47h", st: "Overdue" },
    { type: "Issuing", ref: "ISS-261204-009", src: "MR-2612-0418", item: "6 lines", qty: "-", sl8doc: "", by: "", updated: "04-Dec 13:40", age: "30m", st: "Pending" },
    { type: "Issuing", ref: "ISS-261204-008", src: "MR-2612-0417", item: "057-0137-T", qty: "10 ME", sl8doc: "SL-I-120933", by: "Pim W.", updated: "04-Dec 10:30", age: "", st: "Completed" },
    { type: "Issuing", ref: "ISS-261203-014", src: "MR-2612-0412", item: "4 lines", qty: "-", sl8doc: "", by: "", updated: "03-Dec 14:45", age: "23h", st: "Overdue" }
  ],

  /* KPI values are illustrative only. No real target or baseline yet. */
  kpi: {
    primary: [
      { k: "Inventory Quantity Accuracy", before: 88.0, now: 96.4, target: 98.0 },
      { k: "Location Accuracy", before: 81.0, now: 93.1, target: 97.0 }
    ],
    secondary: [
      { k: "Receiving Time", before: 42, now: 28, unit: "min / PO", better: "down" },
      { k: "Put-away Time", before: 18, now: 11, unit: "min / pallet", better: "down" },
      { k: "Picking Time", before: 25, now: 17, unit: "min / MR", better: "down" },
      { k: "Issuing Time", before: 12, now: 8, unit: "min / MR", better: "down" },
      { k: "Operation Error", before: 14, now: 6, unit: "cases / month", better: "down" },
      { k: "Pending SL8 Transactions", before: 31, now: 8, unit: "open items", better: "down" }
    ],
    months: ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov"],
    trendQty: [87.5, 88.4, 90.2, 92.8, 94.9, 96.4],
    trendLoc: [80.2, 82.0, 85.1, 88.6, 91.0, 93.1],
    byLocation: [ { k: "Zone A - Shelf", v: 95.2 }, { k: "Zone B - Pallet rack", v: 87.5 }, { k: "Zone C - Bin", v: 98.1 }, { k: "Zone D - Heavy parts", v: 91.0 }, { k: "Zone E - Electrical", v: 93.3 }, { k: "Yard - Raw material", v: 89.4 } ],
    byCategory: [ { k: "Fastener", v: 97.8 }, { k: "Brake", v: 96.1 }, { k: "Electrical", v: 95.0 }, { k: "Axle", v: 92.4 }, { k: "Structure", v: 90.6 }, { k: "Raw material", v: 88.9 } ]
  }
};
