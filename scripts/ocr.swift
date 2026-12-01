// Reads a scanned PDF's text with macOS Vision, on this Mac, and prints it as PdfLine JSON (scripts/read-payslips.ts):
// [{page, top, left, text}] in PDF points, top measured from the page's top, like pdfLines.ts.
import AppKit
import Foundation
import PDFKit
import Vision

struct Line: Encodable {
  let page: Int
  let top: Int
  let left: Int
  let text: String
}

let path = CommandLine.arguments[1]
guard let document = PDFDocument(url: URL(fileURLWithPath: path)) else {
  FileHandle.standardError.write("cannot open \(path)\n".data(using: .utf8)!)
  exit(1)
}
var lines: [Line] = []
for index in 0..<document.pageCount {
  guard let page = document.page(at: index) else { continue }
  let bounds = page.bounds(for: .mediaBox)
  let scale: CGFloat = 3
  let size = NSSize(width: bounds.width * scale, height: bounds.height * scale)
  let image = page.thumbnail(of: size, for: .mediaBox)
  guard let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) else { continue }
  let request = VNRecognizeTextRequest()
  request.recognitionLevel = .accurate
  request.recognitionLanguages = ["fr-FR"]
  request.usesLanguageCorrection = false
  try VNImageRequestHandler(cgImage: cgImage, options: [:]).perform([request])
  for observation in request.results ?? [] {
    guard let candidate = observation.topCandidates(1).first else { continue }
    let box = observation.boundingBox
    lines.append(
      Line(
        page: index + 1,
        top: Int(((1 - box.maxY) * bounds.height).rounded()),
        left: Int((box.minX * bounds.width).rounded()),
        text: candidate.string.trimmingCharacters(in: .whitespaces)))
  }
}
let encoder = JSONEncoder()
print(String(data: try encoder.encode(lines), encoding: .utf8)!)
