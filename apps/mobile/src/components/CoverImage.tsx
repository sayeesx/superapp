import React from 'react';
import {
  Image,
  type ImageResizeMode,
  type ImageSourcePropType,
  type ImageStyle,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

/**
 * Modern RN 0.88 replacement for deprecated ImageBackground using an absolutely
 * positioned Image inside a clipped View.
 */
export function CoverImage({
  source,
  style,
  imageStyle,
  resizeMode = 'cover',
  children,
}: {
  source: ImageSourcePropType;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  resizeMode?: ImageResizeMode;
  children?: React.ReactNode;
}) {
  return (
    <View style={[styles.container, style]}>
      <Image
        source={source}
        resizeMode={resizeMode}
        style={[StyleSheet.absoluteFill, styles.fillImg, imageStyle]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    position: 'relative',
  },
  fillImg: {
    width: '100%',
    height: '100%',
  },
});
