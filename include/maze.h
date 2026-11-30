#ifndef ROUTEMAZE_MAZE_H
#define ROUTEMAZE_MAZE_H

#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif
enum {
    MAZE_WALL_TOP = 1,
    MAZE_WALL_RIGHT = 2,
    MAZE_WALL_BOTTOM = 4,
    MAZE_WALL_LEFT = 8,
    MAZE_ALL_WALLS = 15
};

enum {
    MAZE_SOLVER_DFS = 1,
    MAZE_SOLVER_BFS = 2
};

typedef struct Maze Maze;

Maze *maze_create(int width, int height, uint32_t seed);
void maze_destroy(Maze *maze);
int maze_width(const Maze *maze);
int maze_height(const Maze *maze);
int maze_cell_count(const Maze *maze);

int maze_reset_generation(Maze *maze, uint32_t seed, int start_index);
int maze_generate_step(Maze *maze);
int maze_generate_all(Maze *maze);
int maze_generation_complete(const Maze *maze);
int maze_generation_current(const Maze *maze);
int maze_generation_visited(const Maze *maze);
int maze_get_walls(const Maze *maze, int cell_index);

int maze_set_endpoints(Maze *maze, int start_index, int finish_index);
int maze_start(const Maze *maze);
int maze_finish(const Maze *maze);
void maze_reset_search(Maze *maze);
int maze_solve(Maze *maze, int algorithm);
int maze_exploration_count(const Maze *maze);
int maze_exploration_at(const Maze *maze, int position);
int maze_path_count(const Maze *maze);
int maze_path_at(const Maze *maze, int position);
int maze_inspected_count(const Maze *maze);

#ifdef __cplusplus
}
#endif

#endif

