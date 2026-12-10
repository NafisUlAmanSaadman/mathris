import React, { useMemo, useEffect, useRef } from 'react';
import { View, StyleSheet, Animated, useWindowDimensions } from 'react-native';
import { GRID_COLS, GRID_ROWS } from '../constants/config';
import { Colors } from '../constants/theme';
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
}

function BurstCell({ size, color }: { size: number; color: string }) {
  const scale = useRef(new Animated.Value(1)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(scale, {
        toValue: 1.8,
        duration: 350,
        useNativeDriver: true,
      }),
      Animated.timing(opacity, {
        toValue: 0,
        duration: 350,
        useNativeDriver: true,
      }),
    ]);
    animation.start();
    return () => animation.stop();
  }, [scale, opacity]);

  return (
    <Animated.View
      style={{
        position: 'absolute',
        width: size - 2,
        height: size - 2,
        borderRadius: 4,
        backgroundColor: color,
        transform: [{ scale }],
        opacity,
      }}
    />
  );
}

const BoardBackground = React.memo(function BoardBackground({ cellSize }: { cellSize: number }) {
  return (
    <View style={styles.gridOverlay}>
      {Array.from({ length: GRID_ROWS }, (_, row) => (
        <View key={`row-${row}`} style={styles.row}>
          {Array.from({ length: GRID_COLS }, (_, col) => (
            <View
              key={`bg-${row}-${col}`}
              style={[
                styles.cell,
                {
                  width: cellSize - 2,
                  height: cellSize - 2,
                  backgroundColor: Colors.board,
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

function GameBoard({ grid, currentBrick, wrongFlash, bursts }: Props) {
  const { width, height } = useWindowDimensions();
  
  // Keep room for the controls and keypad on short phones.
  const maxCellWidth = Math.floor((width * 0.84) / GRID_COLS);
  const maxCellHeight = Math.floor((height * 0.34) / GRID_ROWS);
  const cellSize = Math.max(9, Math.min(maxCellWidth, maxCellHeight, 32));
  
  const boardWidth = cellSize * GRID_COLS;
  const boardHeight = cellSize * GRID_ROWS;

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
      <BoardBackground cellSize={cellSize} />

      {/* Locked bricks */}
      {grid.map((row, r) =>
        row.map((cell, c) =>
          cell ? (
            <View
              key={`locked-${r}-${c}`}
              style={[
                styles.brickCell,
                {
                  position: 'absolute',
                  left: c * cellSize + 1,
                  top: r * cellSize + 1,
                  width: cellSize - 2,
                  height: cellSize - 2,
                  backgroundColor: cell.color,
                },
              ]}
            />
          ) : null
        )
      )}

      {/* Ghost brick */}
      {currentBrick &&
        ghostRow !== null &&
        currentCells.map(({ row, col }) => {
          const ghostR = ghostRow + (row - currentBrick.row);
          return (
            <View
              key={`ghost-${ghostR}-${col}`}
              style={[
                styles.brickCell,
                {
                  position: 'absolute',
                  left: col * cellSize + 1,
                  top: ghostR * cellSize + 1,
                  width: cellSize - 2,
                  height: cellSize - 2,
                  backgroundColor: currentBrick.tetromino.color,
                  opacity: 0.2,
                },
              ]}
            />
          );
        })}

      {/* Active falling brick */}
      {currentBrick &&
        currentCells.map(({ row, col }) => (
          <View
            key={`active-${row}-${col}`}
            style={[
              styles.brickCell,
              {
                position: 'absolute',
                left: col * cellSize + 1,
                top: row * cellSize + 1,
                width: cellSize - 2,
                height: cellSize - 2,
                backgroundColor: wrongFlash ? Colors.danger : currentBrick.tetromino.color,
              },
            ]}
          />
        ))}

      {/* Bursting cells */}
      {bursts.map(b => (
        <View
          key={b.id}
          style={{
            position: 'absolute',
            left: b.col * cellSize + 1,
            top: b.row * cellSize + 1,
            width: cellSize,
            height: cellSize,
            justifyContent: 'center',
            alignItems: 'center',
            zIndex: 8,
          }}
        >
          <BurstCell size={cellSize} color={b.color} />
        </View>
      ))}

    </View>
  );
}

export default React.memo(GameBoard);

const styles = StyleSheet.create({
  board: {
    backgroundColor: Colors.bgCard,
    borderRadius: 8,
    borderWidth: 1,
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
  row: {
    flexDirection: 'row',
  },
  cell: {
    borderRadius: 2,
  },
  brickCell: {
    borderRadius: 3,
  },
});
