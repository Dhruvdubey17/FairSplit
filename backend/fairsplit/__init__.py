import os

# A tiny PNG can claim a huge canvas, and OpenCV would decode it into gigabytes. 50 million
# pixels still fits a 48 MP phone photo. OpenCV reads this once, when cv2 is first imported,
# so it lives here, ahead of every module that imports cv2.
os.environ.setdefault("OPENCV_IO_MAX_IMAGE_PIXELS", str(50_000_000))
