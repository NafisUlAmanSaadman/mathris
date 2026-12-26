import React, { useMemo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { GRID_COLS, GRID_ROWS } from '../constants/config';
import { Colors, colorWithOpacity } from '../constants/theme';
import type { Grid } from '../engine/engine';
import { getBrickCells, getGhostRow } from '../engine/engine';
import type { FallingBrick } from '../engine/bricks';

interface BurstingCell {
  id: string;
  row: number;
  col: number;
  color: string;
}

interface Props {
  grid: Grid;
  currentBrick: FallingBrick | null;
  wrongFlash: boolean;
  bursts: BurstingCell[];
  width: number;
  height: number;
}

function BurstCell({ width, height, color }: { width: number; height: number; color: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(scale, { toValue: 1.8, duration: 350, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0, duration: 350, useNativeDriver: true }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [scale, opacity]);

  return (
    <Animated.View
      style={{
        width: Math.max(0, width - 2),
        height: Math.max(0, height - 2),
        borderRadius: 4,
        backgroundColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

const BoardBackground = React.memo(function BoardBackground({
  cellWidth,
  cellHeight,
}: {
  cellWidth: number;
  cellHeight: number;
}) {
  return (
    <View style={styles.gridOverlay}>
      {Array.from({ length: GRID_ROWS }, (_, row) => (
        <View key={`row-${row}`} style={[styles.row, { height: cellHeight }]}>
          {Array.from({ length: GRID_COLS }, (_, col) => (
            <View
              key={`bg-${row}-${col}`}
              style={[
                styles.cell,
                {
                  width: Math.max(0, cellWidth - 2),
                  height: Math.max(0, cellHeight - 2),
                  backgroundColor: Colors.board,
                  borderColor: Colors.boardCellBorder,
                  margin: 1,
                },
              ]}
            />
          ))}
        </View>
      ))}
    </View>
  );
});

function GameBoard({ grid, currentBrick, wrongFlash, bursts, width, height }: Props) {
  const cellSize = Math.max(
    0,
    Math.min((width - 2) / GRID_COLS, (height - 2) / GRID_ROWS),
  );
  const boardWidth = cellSize > 0 ? cellSize * GRID_COLS + 2 : 0;
  const boardHeight = cellSize > 0 ? cellSize * GRID_ROWS + 2 : 0;
  const cellWidth = cellSize;
  const cellHeight = cellSize;

  const ghostRow = useMemo(
    () => (currentBrick ? getGhostRow(grid, currentBrick) : null),
    [grid, currentBrick],
  );
  const currentCells = useMemo(
    () => (currentBrick ? getBrickCells(currentBrick) : []),
    [currentBrick],
  );

  return (
    <View style={[styles.board, { width: boardWidth, height: boardHeight }]}>
      <BoardBackground cellWidth={cellWidth} cellHeight={cellHeight} />

      {/* Locked bricks */}
      {grid.map((row, rowIndex) =>
        row.map((cell, colIndex) => cell ? (
          <BrickCell
            key={`locked-${rowIndex}-${colIndex}`}
            style={{ left: colIndex * cellWidth + 1, top: rowIndex * cellHeight + 1, width: Math.max(0, cellWidth - 2), height: Math.max(0, cellHeight - 2) }}
            color={cell.color}
          />
        ) : null),
      )}

      {/* Ghost brick (landing preview with crisp outline in the block's color) */}
      {currentBrick && ghostRow !== null && currentCells.map(({ row, col }) => {
        const ghostCellRow = ghostRow + (row - currentBrick.row);
        return (
          <View
            key={`ghost-${ghostCellRow}-${col}`}
            pointerEvents="none"
            style={[
              styles.ghostCell,
              {
                left: col * cellWidth + 1,
                top: ghostCellRow * cellHeight + 1,
                width: Math.max(0, cellWidth - 2),
                height: Math.max(0, cellHeight - 2),
                borderColor: currentBrick.tetromino.color,
                backgroundColor: colorWithOpacity(currentBrick.tetromino.color, 0.14),
              },
            ]}
          />
        );
      })}

      {/* Active falling brick */}
      {currentBrick && currentCells.map(({ row, col }) => (
        <BrickCell
          key={`active-${row}-${col}`}
          style={{ left: col * cellWidth + 1, top: row * cellHeight + 1, width: Math.max(0, cellWidth - 2), height: Math.max(0, cellHeight - 2) }}
          color={wrongFlash ? Colors.danger : currentBrick.tetromino.color}
        />
      ))}

      {/* One burst animation per cleared grid cell */}
      {bursts.map(burst => (
        <View
          key={burst.id}
          style={{
            position: 'absolute',
            left: burst.col * cellWidth + 1,
            top: burst.row * cellHeight + 1,
            width: cellWidth,
            height: cellHeight,
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 8,
          }}
        >
          <BurstCell width={cellWidth} height={cellHeight} color={burst.color} />
        </View>
      ))}
    </View>
  );
}

function BrickCell({ style, color }: { style: object; color: string }) {
  return (
    <View style={[styles.brickCell, { backgroundColor: toneMap(color) }, style]}>
      <View pointerEvents="none" style={[styles.brickTopLight, { backgroundColor: 'rgba(255,255,255,0.24)' }]} />
      <View pointerEvents="none" style={[styles.brickBottomShade, { backgroundColor: 'rgba(0,0,0,0.2)' }]} />
      <View pointerEvents="none" style={styles.brickInnerEdge} />
    </View>
  );
}

// Compact ACES-like shoulder: preserve the palette while rolling off overly bright colors.
function toneMap(hex: string): string {
  const raw = hex.replace('#', '');
  const mapped = [0, 2, 4].map(offset => {
    const c = parseInt(raw.slice(offset, offset + 2), 16) / 255;
    const aces = Math.max(0, Math.min(1, (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14)));
    return Math.round((0.16 + aces * 0.84) * 255);
  });
  return `rgb(${mapped[0]}, ${mapped[1]}, ${mapped[2]})`;
}

export default React.memo(GameBoard);

const styles = StyleSheet.create({
  board: {
    backgroundColor: Colors.boardFrame,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: Colors.bgBorder,
    overflow: 'hidden',
    position: 'relative',
  },
  gridOverlay: {
    position: 'absolute',
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'column',
  },
  row: { flexDirection: 'row' },
  cell: { borderRadius: 3, borderWidth: 0.5 },
  brickCell: {
    position: 'absolute',
    borderRadius: 3,
    overflow: 'hidden',
  },
  ghostCell: {
    position: 'absolute',
    borderRadius: 3,
    borderWidth: 1.5,
  },
  brickTopLight: { position: 'absolute', left: 1, top: 1, right: 1, height: '22%', borderTopLeftRadius: 2, borderTopRightRadius: 2 },
  brickBottomShade: { position: 'absolute', left: 1, right: 1, bottom: 1, height: '18%', borderBottomLeftRadius: 2, borderBottomRightRadius: 2 },
  brickInnerEdge: { ...StyleSheet.absoluteFill, borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)', borderRadius: 3 },
});
