import AppKit

// Render the mark directly at each resolution. The OS applies the icon mask.
@main
struct Icons {
    static func main() throws {
        let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
        if output.pathExtension == "iconset" {
            for size in [16, 32, 128, 256, 512] {
                let name = "icon_\(size)x\(size)"
                try write(size, to: output.appendingPathComponent(name + ".png"))
                try write(2 * size, to: output.appendingPathComponent(name + "@2x.png"))
            }
        } else {
            try write(180, to: output.appendingPathComponent("apple-touch-icon.png"))
            for size in [192, 512] {
                try write(size, to: output.appendingPathComponent("icon-\(size).png"))
            }
        }
    }

    private static func write(_ pixels: Int, to url: URL) throws {
        let palette = NooklinePalette(dark: false)
        let side = CGFloat(pixels)
        let context = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                                bytesPerRow: 0, space: CGColorSpace(name: CGColorSpace.sRGB)!,
                                bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
        NSColor(palette.background).setFill()
        context.fill(CGRect(x: 0, y: 0, width: side, height: side))
        // Optical center is (14, 13). Give the 28-unit mark a 36-unit canvas.
        let scale = side / 36
        context.translateBy(x: 4 * scale, y: side - 5 * scale)
        context.scaleBy(x: scale, y: -scale)
        NooklineMark.draw(side: 28, palette: palette)
        let rep = NSBitmapImageRep(cgImage: context.makeImage()!)
        try rep.representation(using: .png, properties: [:])!.write(to: url, options: .atomic)
    }
}
