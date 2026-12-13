# 从标准输入逐帧接收 Chrome 原样送出的无损 PNG，封装为方便本地预览的 H.264 文件。
# PyAV 只供可选的审片导出使用，场景本身没有视频依赖。
import sys
import struct
import av


def read_frame():
    """使用定长的字节数头，保留每个浏览器帧的边界。"""
    size = sys.stdin.buffer.read(4)
    if not size:
        return None
    length = struct.unpack('<I', size)[0]
    image = sys.stdin.buffer.read(length)
    if len(image) != length:
        raise EOFError('收到不完整的浏览器帧')
    return image


def encode(path, width, height, fps):
    """按实际采样的帧序列编码，不做插帧、滤镜和画面合成。"""
    decoder = av.CodecContext.create('png', 'r')
    converter = av.video.reformatter.VideoReformatter()
    with av.open(path, mode='w', options={'movflags': '+faststart'}) as video:
        stream = video.add_stream('libx264', rate=fps)
        stream.width = width
        stream.height = height
        stream.pix_fmt = 'yuv420p'
        # 给高清播放器明确标记 BT.709。码率上限避免草浪细节导致瞬时文件过大。
        stream.codec_context.color_range = 1
        stream.codec_context.colorspace = 1
        stream.codec_context.color_primaries = 1
        stream.codec_context.color_trc = 1
        stream.options = {'crf':'19', 'preset':'slow', 'threads':'10',
                          'maxrate':'42000k', 'bufsize':'60000k', 'g':str(fps * 2)}
        frame_index = 0
        while True:
            data = read_frame()
            if data is None:
                break
            # 每个包都是完整 PNG。省略关键帧标记时，FFmpeg 会把后帧当成前帧的差值相加。
            packet = av.Packet(data)
            packet.is_keyframe = True
            image = decoder.decode(packet)[0]
            if (image.width, image.height) != (width, height):
                raise ValueError('帧尺寸异常')
            image = converter.reformat(image, format='yuv420p', src_colorspace='ITU709',
                                       dst_colorspace='ITU709', src_color_range='JPEG', dst_color_range='MPEG')
            image.pts = frame_index
            for packet in stream.encode(image):
                video.mux(packet)
            frame_index += 1
        for packet in stream.encode():
            video.mux(packet)
    check_movie(path, width, height, fps, frame_index)
    print(f'完成 {frame_index} 帧，{width} x {height}，{fps} 帧/秒')


def check_movie(path, width, height, fps, count):
    """解码核对时间轴和每帧的缩略图。草坡的绿色优势与层次可以检出花屏和空帧。"""
    with av.open(path) as movie:
        video = movie.streams.video[0]
        video.thread_type = 'AUTO'
        if (video.width, video.height, video.average_rate) != (width, height, fps):
            raise ValueError('视频画幅或采样率异常')
        actual = 0
        for frame in movie.decode(video):
            if abs(frame.time - actual / fps) > .0001:
                raise ValueError(f'第 {actual} 帧时间轴不连续')
            thumb = frame.reformat(width=96, height=54, format='rgb24', interpolation='AREA')
            plane = thumb.planes[0]
            raw = bytes(plane)
            pixels = b''.join(raw[row*plane.line_size:row*plane.line_size+96*3] for row in range(54))
            red, green = pixels[0::3], pixels[1::3]
            if sum(green) - sum(red) < 8*len(red) or max(green) - min(green) < 36:
                raise ValueError(f'第 {actual} 帧的颜色异常，请检查输入画面和编码器')
            actual += 1
        if actual != count or not actual:
            raise ValueError('视频帧数异常')
        print(f'已逐帧复核 {actual} 帧颜色和时间戳')


if __name__ == '__main__':
    encode(sys.argv[1], *map(int, sys.argv[2:]))
