module.exports = function (api) {
  api.cache(true);
  return {
    presets: ['babel-preset-expo'], // Use ['module:metro-react-native-babel-preset'] if NOT using Expo
    plugins: ["nativewind/babel"],
  };
};