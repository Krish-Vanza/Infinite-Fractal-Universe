// A single silent VP9 track. A WebM cluster holds at most one second so
// block timestamps fit easily in their signed 16-bit millisecond field.
const bytes = (v, n = 1) => Uint8Array.from({ length: n }, (_, i) => v >>> (8 * (n - 1 - i)))
function element(id, ...parts) {
  const length = parts.reduce((sum, p) => sum + (p.size ?? p.byteLength), 0)
  // Four-byte EBML size, excluding the reserved all-ones value.
  if (length >= 0xfffffff) throw Error('Clip too large. Choose a shorter duration.')
  return new Blob([
    bytes(id, Math.ceil(Math.log2(id + 1) / 8)),
    bytes(0x10000000 + length, 4),
    ...parts,
  ])
}
const text = (value) => new TextEncoder().encode(value)
export const fps = 24
function webm(frames, width, height) {
  const header = element(
    0x1a45dfa3,
    element(0x4286, bytes(1)),
    element(0x42f7, bytes(1)),
    element(0x42f2, bytes(4)),
    element(0x42f3, bytes(8)),
    element(0x4282, text('webm')),
    element(0x4287, bytes(4)),
    element(0x4285, bytes(2)),
  )
  const duration = new DataView(new ArrayBuffer(8))
  duration.setFloat64(0, (frames.length * 1000) / fps)
  const info = element(
    0x1549a966,
    element(0x2ad7b1, bytes(1000000, 3)),
    element(0x4d80, text('Fracta')),
    element(0x5741, text('Fracta')),
    element(0x4489, duration),
  )
  const tracks = element(
    0x1654ae6b,
    element(
      0xae,
      element(0xd7, bytes(1)),
      element(0x73c5, bytes(1)),
      element(0x83, bytes(1)),
      element(0x86, text('V_VP9')),
      element(0x23e383, bytes(Math.round(1e9 / fps), 4)),
      element(0xe0, element(0xb0, bytes(width, 2)), element(0xba, bytes(height, 2))),
    ),
  )
  const clusters = []
  for (let start = 0; start < frames.length; start += fps) {
    const ms = (start * 1000) / fps
    const blocks = frames
      .slice(start, start + fps)
      .map(({ timestamp, type, data }) =>
        element(
          0xa3,
          bytes(0x81),
          bytes(Math.round(timestamp / 1000) - ms, 2),
          bytes(type === 'key' ? 128 : 0),
          data,
        ),
      )
    clusters.push(element(0x1f43b675, element(0xe7, bytes(ms, 4)), ...blocks))
  }
  return new Blob([header, element(0x18538067, info, tracks, ...clusters)], { type: 'video/webm' })
}

export async function renderClip(canvas, width, height, seconds, render, signal) {
  const config = { codec: 'vp09.00.40.08', width, height, bitrate: 10000000, framerate: fps }
  if (!(await VideoEncoder.isConfigSupported(config)).supported) {
    throw Error('VP9 unavailable at this size. Try live recording.')
  }
  const frames = []
  let failure
  const encoder = new VideoEncoder({
    output(chunk) {
      const data = new Uint8Array(chunk.byteLength)
      chunk.copyTo(data)
      frames.push({ data, timestamp: chunk.timestamp, type: chunk.type })
    },
    error(e) {
      failure = e
    },
  })
  try {
    encoder.configure(config)
    for (let i = 0; i < seconds * fps; i++) {
      if (failure) throw failure
      if (signal.aborted && i > 0) break
      await render(i, seconds * fps)
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / fps) })
      try {
        encoder.encode(frame, { keyFrame: i % fps === 0 })
      } finally {
        frame.close()
      }
      if (encoder.encodeQueueSize >= 5) await encoder.flush()
    }
    await encoder.flush()
    if (failure) throw failure
    return webm(frames, width, height)
  } finally {
    if (encoder.state !== 'closed') encoder.close()
  }
}
