// Builds the fonts of the two phone apps from the files `next build` has already fetched for the web
// (SIL Open Font License), so captions look the same in all three places.
//
//   node scripts/build-app-fonts.mjs
//
// Google serves each weight as a Thai file and a Latin file. Phones want one file per weight: this puts
// both into one TrueType font. Outlines are read through CoreText, which also sets a variable font to its
// weight; the Thai file's tables that place vowels and tone marks (GSUB, GPOS, GDEF) are kept as they are.
import CoreText
import Foundation

struct Job: Decodable { let family: String; let style: String; let weight: Int; let thai: String; let latin: String; let out: [String] }

func fail(_ s: String) -> Never { FileHandle.standardError.write((s + "\n").data(using: .utf8)!); exit(1) }

extension Data {
    mutating func u16(_ v: Int) { append(UInt8((v >> 8) & 255)); append(UInt8(v & 255)) }
    mutating func u32(_ v: Int) { u16((v >> 16) & 0xffff); u16(v & 0xffff) }
    func r16(_ o: Int) -> Int { Int(self[startIndex + o]) << 8 | Int(self[startIndex + o + 1]) }
    mutating func w16(_ o: Int, _ v: Int) { self[startIndex + o] = UInt8((v >> 8) & 255); self[startIndex + o + 1] = UInt8(v & 255) }
    mutating func w32(_ o: Int, _ v: Int) { w16(o, (v >> 16) & 0xffff); w16(o + 2, v & 0xffff) }
}

func open(_ path: String, weight: Int) -> CTFont {
    guard let data = FileManager.default.contents(atPath: path),
          let list = CTFontManagerCreateFontDescriptorsFromData(data as CFData) as? [CTFontDescriptor], let d = list.first
    else { fail("cannot read \(path)") }
    let probe = CTFontCreateWithFontDescriptor(d, 1000, nil)
    let em = CGFloat(CTFontGetUnitsPerEm(probe))
    let wght = 0x7767_6874
    var desc = d
    if let axes = CTFontCopyVariationAxes(probe) as? [[CFString: Any]], axes.contains(where: { ($0[kCTFontVariationAxisIdentifierKey] as? Int) == wght }) {
        desc = CTFontDescriptorCreateCopyWithAttributes(d, [kCTFontVariationAttribute: [wght: weight]] as CFDictionary)
    }
    return CTFontCreateWithFontDescriptor(desc, em, nil)
}

func table(_ f: CTFont, _ tag: String) -> Data? {
    let t = tag.utf8.reduce(UInt32(0)) { $0 << 8 | UInt32($1) }
    return CTFontCopyTable(f, t, []) as Data?
}

struct Glyph { var data = Data(); var adv = 0; var xMin = 0, yMin = 0, xMax = 0, yMax = 0; var points = 0, contours = 0 }

func glyph(_ f: CTFont, _ g: CGGlyph) -> Glyph {
    var out = Glyph()
    var id = g
    var size = CGSize.zero
    CTFontGetAdvancesForGlyphs(f, .horizontal, &id, &size, 1)
    out.adv = Int(size.width.rounded())
    guard let path = CTFontCreatePathForGlyph(f, g, nil) else { return out }
    typealias P = (x: Int, y: Int, on: Bool)
    var contours: [[P]] = [], cur: [P] = []
    func pt(_ p: CGPoint, _ on: Bool) -> P { (Int(p.x.rounded()), Int(p.y.rounded()), on) }
    func close() {
        if cur.count > 1, let a = cur.first, let b = cur.last, a.x == b.x, a.y == b.y, a.on, b.on { cur.removeLast() }
        if cur.count > 2 { contours.append(cur) }
        cur = []
    }
    path.applyWithBlock { e in
        let p = e.pointee.points
        switch e.pointee.type {
        case .moveToPoint: close(); cur = [pt(p[0], true)]
        case .addLineToPoint: cur.append(pt(p[0], true))
        case .addQuadCurveToPoint: cur.append(pt(p[0], false)); cur.append(pt(p[1], true))
        case .addCurveToPoint: fail("cubic outline")
        case .closeSubpath: close()
        @unknown default: break
        }
    }
    close()
    guard !contours.isEmpty else { return out }
    let all = contours.flatMap { $0 }
    out.xMin = all.map(\.x).min()!; out.xMax = all.map(\.x).max()!; out.yMin = all.map(\.y).min()!; out.yMax = all.map(\.y).max()!
    out.points = all.count; out.contours = contours.count
    var d = Data()
    d.u16(contours.count); d.u16(out.xMin); d.u16(out.yMin); d.u16(out.xMax); d.u16(out.yMax)
    var end = -1
    for c in contours { end += c.count; d.u16(end) }
    d.u16(0) // no instructions
    for p in all { d.append(p.on ? 1 : 0) }
    var last = 0
    for p in all { d.u16(p.x - last); last = p.x }
    last = 0
    for p in all { d.u16(p.y - last); last = p.y }
    while d.count % 4 != 0 { d.append(0) }
    out.data = d
    return out
}

func isThai(_ c: Int) -> Bool { (0x0e01...0x0e5b).contains(c) || c == 0x200c || c == 0x200d || c == 0x25cc }

func build(_ job: Job) {
    let thai = open(job.thai, weight: job.weight), latin = open(job.latin, weight: job.weight)
    let nT = CTFontGetGlyphCount(thai), nL = CTFontGetGlyphCount(latin)
    let em = CTFontGetUnitsPerEm(thai)
    guard CTFontGetUnitsPerEm(latin) == em else { fail("\(job.family): the two files use different units") }
    var glyphs = (0..<nT).map { glyph(thai, CGGlyph($0)) }
    glyphs += (0..<nL).map { glyph(latin, CGGlyph($0)) }

    var map: [(c: Int, g: Int)] = []
    for c in 0x20..<0xfffe where !(0xd800...0xdfff).contains(c) {
        var ch = UniChar(c), g = CGGlyph(0)
        func find(_ f: CTFont) -> Int? { g = 0; return CTFontGetGlyphsForCharacters(f, &ch, &g, 1) && g != 0 ? Int(g) : nil }
        if isThai(c) { if let t = find(thai) { map.append((c, t)) } else if let l = find(latin) { map.append((c, l + nT)) } }
        else if let l = find(latin) { map.append((c, l + nT)) } else if let t = find(thai) { map.append((c, t)) }
    }

    var glyf = Data(), loca = Data(), hmtx = Data()
    for g in glyphs { loca.u32(glyf.count); glyf.append(g.data); hmtx.u16(g.adv); hmtx.u16(g.xMin) }
    loca.u32(glyf.count)

    // runs of characters that map to a run of glyphs
    var runs: [(a: Int, b: Int, g: Int)] = []
    for m in map { if let r = runs.last, r.b + 1 == m.c, r.g + (m.c - r.a) == m.g { runs[runs.count - 1].b = m.c } else { runs.append((m.c, m.c, m.g)) } }
    var f4 = Data()
    let segs = runs + [(0xffff, 0xffff, 0)]
    let n = segs.count, pow = Int(log2(Double(n)))
    f4.u16(4); f4.u16(16 + n * 8); f4.u16(0); f4.u16(n * 2); f4.u16(2 << pow); f4.u16(pow); f4.u16(n * 2 - (2 << pow))
    for s in segs { f4.u16(s.b) }
    f4.u16(0)
    for s in segs { f4.u16(s.a) }
    for s in segs { f4.u16(s.a == 0xffff ? 1 : (s.g - s.a) & 0xffff) }
    for _ in segs { f4.u16(0) }
    var f12 = Data()
    f12.u16(12); f12.u16(0); f12.u32(16 + runs.count * 12); f12.u32(0); f12.u32(runs.count)
    for r in runs { f12.u32(r.a); f12.u32(r.b); f12.u32(r.g) }
    var cmap = Data()
    cmap.u16(0); cmap.u16(2)
    cmap.u16(3); cmap.u16(1); cmap.u32(20)
    cmap.u16(3); cmap.u16(10); cmap.u32(20 + f4.count)
    cmap.append(f4); cmap.append(f12)

    guard var head = table(thai, "head"), var hhea = table(thai, "hhea"), var maxp = table(thai, "maxp"), var os2 = table(thai, "OS/2") else { fail("missing tables") }
    let drawn = glyphs.filter { $0.points > 0 }
    head.w32(8, 0); head.w16(36, drawn.map(\.xMin).min()!); head.w16(38, drawn.map(\.yMin).min()!); head.w16(40, drawn.map(\.xMax).max()!); head.w16(42, drawn.map(\.yMax).max()!)
    head.w16(44, job.weight >= 700 ? 1 : 0); head.w16(50, 1)
    hhea.w16(10, glyphs.map(\.adv).max()!); hhea.w16(34, glyphs.count)
    maxp.w16(4, glyphs.count); maxp.w16(6, glyphs.map(\.points).max()!); maxp.w16(8, glyphs.map(\.contours).max()!); maxp.w16(10, 0); maxp.w16(12, 0)
    maxp.w16(14, 1); for o in stride(from: 16, to: 28, by: 2) { maxp.w16(o, 0) }; maxp.w16(28, 0); maxp.w16(30, 0)
    os2.w16(4, job.weight); os2.w16(62, job.weight == 400 ? 0x40 : job.weight >= 700 ? 0x20 : 0); os2.w16(64, map.first!.c); os2.w16(66, min(0xffff, map.last!.c))

    var post = Data(); post.u32(0x30000); post.u32(0); post.u16(-100); post.u16(50); for _ in 0..<5 { post.u32(0) }

    let ps = "\(job.family.replacingOccurrences(of: " ", with: ""))-\(job.style.replacingOccurrences(of: " ", with: ""))"
    let plain = job.style == "Regular" || job.style == "Bold"
    let names: [(Int, String)] = [
        (0, "SIL Open Font License 1.1. Thai and Latin parts of \(job.family) joined for the Edity apps."),
        (1, plain ? job.family : "\(job.family) \(job.style)"), (2, plain ? job.style : "Regular"), (3, "\(ps);edity"),
        (4, "\(job.family) \(job.style)"), (5, "Version 1.000"), (6, ps), (13, "This Font Software is licensed under the SIL Open Font License, Version 1.1."), (14, "https://openfontlicense.org"),
        (16, job.family), (17, job.style),
    ]
    var name = Data(), strings = Data()
    name.u16(0); name.u16(names.count); name.u16(6 + names.count * 12)
    for (id, s) in names { let b = s.data(using: .utf16BigEndian)!; name.u16(3); name.u16(1); name.u16(0x409); name.u16(id); name.u16(b.count); name.u16(strings.count); strings.append(b) }
    name.append(strings)

    var tables: [(String, Data)] = [("cmap", cmap), ("glyf", glyf), ("head", head), ("hhea", hhea), ("hmtx", hmtx), ("loca", loca), ("maxp", maxp), ("name", name), ("OS/2", os2), ("post", post)]
    for t in ["GDEF", "GPOS", "GSUB"] { if let d = table(thai, t) { tables.append((t, d)) } }
    tables.sort { $0.0 < $1.0 }

    func sum(_ d: Data) -> Int { var s: UInt32 = 0; var i = 0; let b = [UInt8](d) + [0, 0, 0]; while i < d.count { s = s &+ (UInt32(b[i]) << 24 | UInt32(b[i + 1]) << 16 | UInt32(b[i + 2]) << 8 | UInt32(b[i + 3])); i += 4 }; return Int(s) }
    let k = Int(log2(Double(tables.count)))
    var font = Data(); font.u32(0x10000); font.u16(tables.count); font.u16(16 << k); font.u16(k); font.u16(tables.count * 16 - (16 << k))
    var body = Data(), headAt = 0
    let start = 12 + tables.count * 16
    for (tag, d) in tables {
        if tag == "head" { headAt = start + body.count }
        font.append(tag.data(using: .ascii)!); font.u32(sum(d)); font.u32(start + body.count); font.u32(d.count)
        body.append(d); while body.count % 4 != 0 { body.append(0) }
    }
    font.append(body)
    font.w32(headAt + 8, (0xb1b0_afba - sum(font)) & 0xffff_ffff)
    for o in job.out {
        try? FileManager.default.createDirectory(atPath: (o as NSString).deletingLastPathComponent, withIntermediateDirectories: true)
        do { try font.write(to: URL(fileURLWithPath: o)) } catch { fail("\(error)") }
    }
    print("\(ps)  \(glyphs.count) glyphs, \(map.count) characters, \(font.count / 1024) KB")
}

guard CommandLine.arguments.count > 1, let d = FileManager.default.contents(atPath: CommandLine.arguments[1]), let jobs = try? JSONDecoder().decode([Job].self, from: d) else { fail("usage: app-fonts jobs.json") }
jobs.forEach(build)
