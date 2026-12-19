import {readAsArrayBuffer} from '../common/readers.js';

const loadImage = (src) => new Promise((resolve, reject) => {
  const image = new Image();
  image.onload = () => resolve(image);
  image.onerror = () => reject(new Error(`Could not load image: ${src}`));
  image.src = src;
});

const canvasToBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) {
      resolve(blob);
    } else {
      reject(new Error('Could not read <canvas> as blob'));
    }
  });
});

const writeUint32 = (array, offset, value) => {
  new DataView(array.buffer, array.byteOffset, array.byteLength).setUint32(offset, value);
};

const makeEntry = (type, data) => {
  const entry = new Uint8Array(8 + data.length);
  for (let i = 0; i < 4; i++) {
    entry[i] = type.charCodeAt(i);
  }
  writeUint32(entry, 4, entry.length);
  entry.set(data, 8);
  return entry;
};

const concat = (arrays) => {
  const result = new Uint8Array(arrays.reduce((total, array) => total + array.length, 0));
  let offset = 0;
  for (const array of arrays) {
    result.set(array, offset);
    offset += array.length;
  }
  return result;
};

// The PackBits variant used by ICNS
const packBits = (input) => {
  const output = [];
  let i = 0;
  while (i < input.length) {
    const byte = input[i];
    if (i + 2 >= input.length) {
      output.push(input.length - i - 1, ...input.subarray(i));
      break;
    }
    if (byte === input[i + 1] && byte === input[i + 2]) {
      let j = i + 2;
      let length = 3;
      while (++j < input.length && byte === input[j] && length < 130) {
        length++;
      }
      output.push(length + 125, byte);
      i = j;
    } else {
      let j = i + 2;
      let length = 3;
      let previous = input[j];
      let repeatLength = 1;
      while (++j < input.length && length < 128) {
        if (previous === input[j]) {
          if (++repeatLength > 2) {
            break;
          }
        } else {
          previous = input[j];
          repeatLength = 1;
        }
        length++;
      }
      if (repeatLength > 2) {
        j -= 2;
        length -= 2;
      }
      output.push(length - 1, ...input.subarray(i, j));
      i = j;
    }
  }
  return output;
};

const encodeARGB = (rgba) => {
  const channel = (offset) => {
    const result = new Uint8Array(rgba.length / 4);
    for (let i = 0; i < result.length; i++) {
      result[i] = rgba[i * 4 + offset];
    }
    return packBits(result);
  };
  return new Uint8Array([
    ...'ARGB'.split('').map((i) => i.charCodeAt(0)),
    ...channel(3),
    ...channel(0),
    ...channel(1),
    ...channel(2)
  ]);
};

const pngToAppleICNS = async (pngData) => {
  const FORMATS = [
    { type: 'ic04', size: 16 },
    { type: 'ic07', size: 128 },
    { type: 'ic08', size: 256 },
    { type: 'ic09', size: 512 },
    { type: 'ic10', size: 1024 },
    { type: 'ic11', size: 32 },
    { type: 'ic12', size: 64 },
    { type: 'ic13', size: 256 },
    { type: 'ic14', size: 512 },
  ];

  // Read the Image.
  const pngDataBlob = new Blob([pngData], {
    type: 'image/png'
  });
  const url = URL.createObjectURL(pngDataBlob);
  const image = await loadImage(url);

  // Determine the formats to create
  const eligibleFormats = FORMATS.filter((format) => {
    // Always include the smallest size so that tiny images will get at least 1 image.
    if (format.size === 16) {
      return true;
    }
    return image.width >= format.size && image.height >= format.size;
  });

  // Create a single canvas to be used for conversion
  // Creating many canvases is prone to error in Safari
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('cannot get canvas rendering context');
  }

  const entries = [];
  for (const format of eligibleFormats) {
    // Use the canvas to scale the image.
    const formatSize = format.size;
    canvas.width = formatSize;
    canvas.height = formatSize;
    ctx.drawImage(image, 0, 0, formatSize, formatSize);

    if (format.type === 'ic04') {
      const imageData = ctx.getImageData(0, 0, formatSize, formatSize);
      entries.push(makeEntry(format.type, encodeARGB(imageData.data)));
    } else {
      const blob = await canvasToBlob(canvas);
      const arrayBuffer = await readAsArrayBuffer(blob);
      entries.push(makeEntry(format.type, new Uint8Array(arrayBuffer)));
    }
  }

  return makeEntry('icns', concat(entries));
};

export default pngToAppleICNS;
