module.exports = ({ electronPlatformName }) => {
  if (electronPlatformName === 'win32' && process.platform !== 'win32') {
    throw new Error('Build the Windows package on Windows to use a Windows better-sqlite3 binary.')
  }
}
