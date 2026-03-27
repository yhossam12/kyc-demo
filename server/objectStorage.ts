import { Client } from '@replit/object-storage';
import path from 'path'; // Keep path import for potential future use or if other parts of the file rely on it implicitly.

// Singleton Object Storage client
let objectStorageClient: Client | null = null;

const getObjectStorageClient = (): Client => {
  if (!objectStorageClient) {
    try {
      objectStorageClient = new Client();
      console.log('✅ Object Storage client initialized successfully');
    } catch (error) {
      console.error('❌ Failed to initialize Object Storage client:', error);
      throw new Error('Object Storage initialization failed');
    }
  }
  return objectStorageClient;
};

export const uploadRegistrationDocument = async (
  file: Express.Multer.File,
  userId: string,
  documentType: string
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const filename = `${userId}-documents-${documentType}-${uniqueSuffix}${ext}`;
  const objectPath = `documents/${filename}`;

  try {
    // Upload file to Object Storage
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`Registration document uploaded to Object Storage: ${objectPath}`);
    return objectPath;
  } catch (error) {
    console.error(`Error uploading registration document: ${error}`);
    throw new Error(`Failed to upload registration document: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const uploadProductFile = async (
  file: Express.Multer.File,
  folder: string
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const filename = `${folder}-${uniqueSuffix}${ext}`;
  const objectPath = `${folder}/${filename}`;

  try {
    console.log(`🔄 Uploading file to Object Storage: ${objectPath}, size: ${file.buffer.length} bytes, type: ${file.mimetype}`);
    
    // Ensure buffer is not empty
    if (!file.buffer || file.buffer.length === 0) {
      throw new Error('File buffer is empty');
    }

    // Upload directly without expecting a result wrapper
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`✅ Product file uploaded to Object Storage: ${objectPath}, size: ${file.buffer.length} bytes`);
    return objectPath;
  } catch (error) {
    console.error(`❌ Error uploading product file: ${error}`);
    throw new Error(`Failed to upload product file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const uploadBlogFile = async (
  file: Express.Multer.File,
  folder: string
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const filename = `${folder}-${uniqueSuffix}${ext}`;
  const objectPath = `${folder}/${filename}`;

  try {
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`Blog file uploaded to Object Storage: ${objectPath}`);
    return objectPath;
  } catch (error) {
    console.error(`Error uploading blog file: ${error}`);
    throw new Error(`Failed to upload blog file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const uploadDocumentFile = async (
  file: Express.Multer.File,
  folder: string,
  userId?: number
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const prefix = userId ? `${userId}-${folder}` : folder;
  const filename = `${prefix}-${uniqueSuffix}${ext}`;
  const objectPath = `${folder}/${filename}`;

  try {
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`Document file uploaded to Object Storage: ${objectPath}`);
    return objectPath;
  } catch (error) {
    console.error(`Error uploading document file: ${error}`);
    throw new Error(`Failed to upload document file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const uploadGenericFile = async (
  file: Express.Multer.File,
  folder: string,
  prefix?: string
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const filePrefix = prefix || folder;
  const filename = `${filePrefix}-${uniqueSuffix}${ext}`;
  const objectPath = `${folder}/${filename}`;

  try {
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`Generic file uploaded to Object Storage: ${objectPath}`);
    return objectPath;
  } catch (error) {
    console.error(`Error uploading generic file: ${error}`);
    throw new Error(`Failed to upload generic file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const downloadFile = async (objectPath: string): Promise<Buffer> => {
  try {
    const fileBuffer = await getObjectStorageClient().downloadAsBytes(objectPath);
    console.log(`File downloaded from Object Storage: ${objectPath}`);
    
    // Handle different return types from downloadAsBytes
    if (fileBuffer instanceof Uint8Array) {
      return Buffer.from(fileBuffer);
    } else if (fileBuffer instanceof ArrayBuffer) {
      return Buffer.from(fileBuffer);
    } else if (Buffer.isBuffer(fileBuffer)) {
      return fileBuffer;
    } else {
      // If it's some other type, try to convert it
      return Buffer.from(new Uint8Array(fileBuffer));
    }
  } catch (error) {
    console.error(`Error downloading file from Object Storage: ${error}`);
    throw new Error(`Failed to download file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const deleteFile = async (objectPath: string): Promise<void> => {
  try {
    await getObjectStorageClient().delete(objectPath);
    console.log(`File deleted from Object Storage: ${objectPath}`);
  } catch (error) {
    console.error(`Error deleting file from Object Storage: ${error}`);
    throw new Error(`Failed to delete file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export const fileExists = async (objectPath: string): Promise<boolean> => {
  try {
    await getObjectStorageClient().downloadAsBytes(objectPath); // Attempt to download to check existence
    return true;
  } catch (error) {
    // If downloadAsBytes throws an error, it likely means the file doesn't exist or there was a permission issue.
    // For simplicity, we'll treat any error here as the file not existing.
    // A more robust solution might inspect the error type.
    return false;
  }
};

export const getFileUrl = (objectPath: string): string => {
  // For Object Storage, we'll serve files through our API endpoints
  return `/uploads/${objectPath}`;
};

export const getSignedImageUrl = (folder: string, filename: string): string => {
  // Generate signed URL for images
  return `/api/image-url/${folder}/${filename}`;
};

// Helper function to get content type from file extension
export const getContentTypeFromExtension = (filename: string): string => {
  const ext = path.extname(filename).toLowerCase();
  const contentTypes: { [key: string]: string } = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
    '.bmp': 'image/bmp',
    '.tiff': 'image/tiff',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
    '.pdf': 'application/pdf',
    '.txt': 'text/plain',
    '.json': 'application/json',
    '.csv': 'text/csv',
    '.xml': 'application/xml',
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
  };
  
  return contentTypes[ext] || 'application/octet-stream';
};

// Alias for compatibility with routes.ts
export const getContentType = getContentTypeFromExtension;

// Add missing uploadToObjectStorage function
export const uploadToObjectStorage = async (
  file: Express.Multer.File,
  folder: string,
  userId?: number
): Promise<string> => {
  const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
  const ext = path.extname(file.originalname);
  const prefix = userId ? `${userId}-${folder}` : folder;
  const filename = `${prefix}-${uniqueSuffix}${ext}`;
  const objectPath = `${folder}/${filename}`;

  try {
    console.log(`🔄 Uploading file to Object Storage: ${objectPath}, size: ${file.buffer.length} bytes, type: ${file.mimetype}`);
    
    // Ensure buffer is not empty
    if (!file.buffer || file.buffer.length === 0) {
      throw new Error('File buffer is empty');
    }

    // Upload directly without expecting a result wrapper
    await getObjectStorageClient().uploadFromBytes(objectPath, file.buffer, {
      contentType: file.mimetype
    });

    console.log(`✅ File uploaded to Object Storage: ${objectPath}, size: ${file.buffer.length} bytes`);
    return objectPath;
  } catch (error) {
    console.error(`❌ Error uploading file to Object Storage: ${error}`);
    throw new Error(`Failed to upload file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

// Add missing getObjectBuffer function
export const getObjectBuffer = async (objectPath: string): Promise<Buffer> => {
  try {
    console.log(`🔄 Downloading file from Object Storage: ${objectPath}`);
    
    const client = getObjectStorageClient();
    
    // According to Replit docs, downloadAsBytes should return Buffer directly
    const fileBuffer = await client.downloadAsBytes(objectPath);
    console.log(`📥 Downloaded using downloadAsBytes, type: ${typeof fileBuffer}, constructor: ${fileBuffer?.constructor?.name}`);
    
    // LOG ALL RESPONSE DATA
    //console.log(`📊 RAW RESPONSE DATA:`, JSON.stringify(fileBuffer, null, 2));
    //console.log(`📊 Response keys:`, Object.keys(fileBuffer || {}));
    //console.log(`📊 Response has 'ok' property:`, 'ok' in fileBuffer);
   // console.log(`📊 Response has 'value' property:`, 'value' in fileBuffer);
    //console.log(`📊 Response has 'error' property:`, 'error' in fileBuffer);
    
    // Check if it's already a Buffer
    if (Buffer.isBuffer(fileBuffer)) {
      console.log(`✅ Direct Buffer response: ${fileBuffer.length} bytes`);
      return fileBuffer;
    }
    
    // Handle Uint8Array response
    if (fileBuffer instanceof Uint8Array) {
      const buffer = Buffer.from(fileBuffer);
      console.log(`✅ Converted from Uint8Array: ${buffer.length} bytes`);
      return buffer;
    }
    
    // Handle ArrayBuffer response
    if (fileBuffer instanceof ArrayBuffer) {
      const buffer = Buffer.from(fileBuffer);
      console.log(`✅ Converted from ArrayBuffer: ${buffer.length} bytes`);
      return buffer;
    }
    
    // Handle object responses (which might be the issue)
    if (typeof fileBuffer === 'object' && fileBuffer !== null) {
      console.log(`📊 Object response keys:`, Object.keys(fileBuffer));
      
      // Check if it's a Result object with error
      if (fileBuffer.error) {
        console.error(`❌ Object Storage error:`, fileBuffer.error);
        throw new Error(`Object Storage error: ${fileBuffer.error.message || fileBuffer.error}`);
      }
      
      // Check if it's a Result object with value
      if (fileBuffer.ok && fileBuffer.value) {
        const actualBuffer = fileBuffer.value;
        console.log(`📊 ACTUAL VALUE TYPE:`, typeof actualBuffer);
        console.log(`📊 ACTUAL VALUE CONSTRUCTOR:`, actualBuffer?.constructor?.name);
        console.log(`📊 ACTUAL VALUE DATA:`, actualBuffer);
        
        if (Buffer.isBuffer(actualBuffer)) {
          console.log(`✅ Buffer from Result.value: ${actualBuffer.length} bytes`);
          return actualBuffer;
        }
        if (actualBuffer instanceof Uint8Array) {
          const buffer = Buffer.from(actualBuffer);
          console.log(`✅ Uint8Array from Result.value: ${buffer.length} bytes`);
          return buffer;
        }
        if (actualBuffer instanceof ArrayBuffer) {
          const buffer = Buffer.from(actualBuffer);
          console.log(`✅ ArrayBuffer from Result.value: ${buffer.length} bytes`);
          return buffer;
        }
        
        // Check if it's an Array containing a Buffer (which is what we're seeing)
        if (Array.isArray(actualBuffer)) {
          console.log(`📊 ACTUAL VALUE IS ARRAY with length:`, actualBuffer.length);
          
          if (actualBuffer.length === 1 && Buffer.isBuffer(actualBuffer[0])) {
            const buffer = actualBuffer[0];
            console.log(`✅ Extracted Buffer from Array: ${buffer.length} bytes`);
            return buffer;
          }
          
          // If it's an array of numbers, convert to Buffer
          if (actualBuffer.length > 0 && actualBuffer.every(val => typeof val === 'number')) {
            const buffer = Buffer.from(actualBuffer);
            console.log(`✅ Converted Array of numbers to Buffer: ${buffer.length} bytes`);
            return buffer;
          }
        }
        
        // If it's an object with numbered keys (Buffer-like structure)
        if (typeof actualBuffer === 'object' && actualBuffer !== null && !Array.isArray(actualBuffer)) {
          const bufferKeys = Object.keys(actualBuffer);
          console.log(`📊 VALUE OBJECT KEYS:`, bufferKeys);
          
          if (bufferKeys.length > 0 && bufferKeys.every(key => /^\d+$/.test(key))) {
            const values = bufferKeys.map(key => actualBuffer[key]).filter(val => typeof val === 'number');
            console.log(`📊 EXTRACTED VALUES:`, values.slice(0, 10), '... (showing first 10)');
            
            if (values.length === bufferKeys.length) {
              const buffer = Buffer.from(values);
              console.log(`✅ Converted from indexed Result.value: ${buffer.length} bytes`);
              return buffer;
            }
          }
        }
      }
      
      // Handle buffer-like objects with data property
      if (Array.isArray(fileBuffer.data)) {
        const buffer = Buffer.from(fileBuffer.data);
        console.log(`✅ Converted from data array: ${buffer.length} bytes`);
        return buffer;
      }
      
      // Handle numbered index properties directly on fileBuffer
      const keys = Object.keys(fileBuffer);
      if (keys.length > 0 && keys.every(key => /^\d+$/.test(key))) {
        const values = keys.map(key => fileBuffer[key]).filter(val => typeof val === 'number');
        console.log(`📊 DIRECT INDEXED VALUES:`, values.slice(0, 10), '... (showing first 10)');
        
        if (values.length === keys.length) {
          const buffer = Buffer.from(values);
          console.log(`✅ Converted from indexed object: ${buffer.length} bytes`);
          return buffer;
        }
      }
      
      throw new Error(`Unexpected object structure from Object Storage: ${JSON.stringify(Object.keys(fileBuffer))}`);
    }
    
    throw new Error(`Unexpected response type: ${typeof fileBuffer}`);
    
  } catch (error) {
    console.error(`❌ Error downloading file from Object Storage: ${error}`);
    throw new Error(`Failed to download file: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
};

export { objectStorageClient }; // Export the client instance itself if needed elsewhere, though the functions should be the primary interface.