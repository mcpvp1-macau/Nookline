import SwiftUI

// Same roofline as the web header. macOS tints the menu bar template for contrast.
enum NooklineMark {
    static let menuIcon = image(palette: nil)
    private static let light = image(palette: NooklinePalette(dark: false))
    private static let dark = image(palette: NooklinePalette(dark: true))

    static func panelIcon(_ palette: NooklinePalette) -> NSImage {
        palette.dark ? dark : light
    }

    private static func image(palette: NooklinePalette?) -> NSImage {
        let size: CGFloat = palette == nil ? 18 : 22
        let image = NSImage(size: NSSize(width: size, height: size), flipped: true) { bounds in
            draw(side: bounds.width, palette: palette)
            return true
        }
        image.isTemplate = palette == nil
        return image
    }

    // The same 28-point, top-left coordinate space as the header SVG.
    static func draw(side: CGFloat, palette: NooklinePalette?) {
        let scale = side / 28
        let bars = NSBezierPath()
        for (index, top) in [12.0, 7, 2, 7, 17].enumerated() {
            bars.appendRect(NSRect(x: (1.25 + CGFloat(index) * 5.5) * scale,
                                   y: top * scale, width: 3.5 * scale, height: (24 - top) * scale))
        }
        NSColor(palette?.ink ?? .black).setFill()
        bars.fill()
        NSColor(palette?.accent ?? .black).setFill()
        NSBezierPath(ovalIn: NSRect(x: 22.8 * scale, y: 9.8 * scale,
                                    width: 4.4 * scale, height: 4.4 * scale)).fill()
    }
}
