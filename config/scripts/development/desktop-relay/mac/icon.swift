import Cocoa

let folder = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
for size in [16, 32, 128, 256, 512] {
    for scale in [1,2] {
        let n = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: n, pixelsHigh: n, bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
        let graphics = NSGraphicsContext(bitmapImageRep: bitmap)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = graphics
        graphics.cgContext.scaleBy(x: CGFloat(n)/1024, y: CGFloat(n)/1024)
        let plate = NSBezierPath(roundedRect: NSRect(x: 90,y: 90,width: 844,height: 844),xRadius: 195,yRadius: 195)
        NSGradient(starting: .systemIndigo, ending: .systemTeal)!.draw(in: plate, angle: 55)
        NSColor.white.setStroke()
        let screen = NSBezierPath(roundedRect: NSRect(x: 222,y: 342,width: 580,height: 424),xRadius: 60,yRadius: 60)
        screen.lineWidth = 46
        screen.stroke()
        let glyph = NSBezierPath()
        glyph.move(to: NSPoint(x: 370,y: 645))
        glyph.line(to: NSPoint(x: 465,y: 554))
        glyph.line(to: NSPoint(x: 370,y: 463))
        glyph.move(to: NSPoint(x: 407,y: 245))
        glyph.line(to: NSPoint(x: 617,y: 245))
        glyph.lineWidth = 52
        glyph.lineCapStyle = .round
        glyph.lineJoinStyle = .round
        glyph.stroke()
        ("2" as NSString).draw(at: NSPoint(x: 524,y: 420), withAttributes: [.font:NSFont.monospacedSystemFont(ofSize: 225,weight: .bold),.foregroundColor:NSColor.white])
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(size)x\(size)" + (scale == 1 ? "" : "@2x") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(filename))
    }
}
