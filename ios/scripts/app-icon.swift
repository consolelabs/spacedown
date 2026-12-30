// app-icon.swift <in.png> <out.png>: the iOS icon from the icon of the Mac app.
// The Mac icon is a rounded tile with a clear margin. iOS wants a full, opaque square and rounds
// it by itself, so the tile grows to the edges and its own colours fill the corners.
import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

let size = 1024, tile = 824
let from = URL(fileURLWithPath: CommandLine.arguments[1]), to = URL(fileURLWithPath: CommandLine.arguments[2])
guard let source = CGImageSourceCreateWithURL(from as CFURL, nil), let icon = CGImageSourceCreateImageAtIndex(source, 0, nil),
      icon.width == size, icon.height == size,
      // One column of the tile, between the letter and the arrow, stretched over the whole square.
      let column = icon.cropping(to: CGRect(x: 536, y: 104, width: 1, height: 816)),
      let canvas = CGContext(data: nil, width: size, height: size, bitsPerComponent: 8, bytesPerRow: 0,
                             space: CGColorSpace(name: CGColorSpace.sRGB)!, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)
else { fatalError("app-icon: cannot read a 1024 pixel icon from \(from.path)") }
let full = CGRect(x: 0, y: 0, width: size, height: size)
canvas.draw(column, in: full)
let margin = CGFloat(size) * (CGFloat(size) / CGFloat(tile) - 1) / 2
canvas.draw(icon, in: full.insetBy(dx: -margin, dy: -margin))
guard let out = CGImageDestinationCreateWithURL(to as CFURL, UTType.png.identifier as CFString, 1, nil) else { fatalError("app-icon: cannot write \(to.path)") }
CGImageDestinationAddImage(out, canvas.makeImage()!, nil)
guard CGImageDestinationFinalize(out) else { fatalError("app-icon: cannot write \(to.path)") }
