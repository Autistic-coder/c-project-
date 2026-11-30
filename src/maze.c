#include "maze.h"

#include <limits.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>

#ifdef __EMSCRIPTEN__
#include <emscripten/emscripten.h>
#define MAZE_EXPORT EMSCRIPTEN_KEEPALIVE
#else
#define MAZE_EXPORT
#endif

struct Maze {
    int width;
    int height;
    int count;
    uint8_t *walls;
    uint8_t *generation_seen;
    int *generation_stack;
    int generation_top;
    int generation_current;
    int generation_visited_count;
    int generation_done;
    uint32_t random_state;
    int start;
    int finish;
    int *exploration;
    int exploration_count;
    int *path;
    int path_count;
    int inspected_count;
};

static int valid_cell(const Maze *maze, int index) {
    return maze != NULL && index >= 0 && index < maze->count;
}

static uint32_t next_random(Maze *maze) {
    uint32_t value = maze->random_state;
    if (value == 0U) {
        value = 0x9e3779b9U;
    }
    value ^= value << 13U;
    value ^= value >> 17U;
    value ^= value << 5U;
    maze->random_state = value;
    return value;
}

static int neighbor_index(const Maze *maze, int index, int direction) {
    int x;
    int y;
    if (!valid_cell(maze, index)) {
        return -1;
    }
    x = index % maze->width;
    y = index / maze->width;
    switch (direction) {
        case 0: return y > 0 ? index - maze->width : -1;
        case 1: return x + 1 < maze->width ? index + 1 : -1;
        case 2: return y + 1 < maze->height ? index + maze->width : -1;
        case 3: return x > 0 ? index - 1 : -1;
        default: return -1;
    }
}

static int direction_between(const Maze *maze, int from, int to) {
    int direction;
    for (direction = 0; direction < 4; ++direction) {
        if (neighbor_index(maze, from, direction) == to) {
            return direction;
        }
    }
    return -1;
}

static void open_passage(Maze *maze, int from, int to) {
    static const uint8_t wall_bits[4] = {
        MAZE_WALL_TOP, MAZE_WALL_RIGHT, MAZE_WALL_BOTTOM, MAZE_WALL_LEFT
    };
    static const uint8_t opposite_bits[4] = {
        MAZE_WALL_BOTTOM, MAZE_WALL_LEFT, MAZE_WALL_TOP, MAZE_WALL_RIGHT
    };
    int direction = direction_between(maze, from, to);
    if (direction >= 0) {
        maze->walls[from] &= (uint8_t)~wall_bits[direction];
        maze->walls[to] &= (uint8_t)~opposite_bits[direction];
    }
}

static int passage_is_open(const Maze *maze, int from, int direction) {
    static const uint8_t wall_bits[4] = {
        MAZE_WALL_TOP, MAZE_WALL_RIGHT, MAZE_WALL_BOTTOM, MAZE_WALL_LEFT
    };
    return (maze->walls[from] & wall_bits[direction]) == 0U;
}

MAZE_EXPORT Maze *maze_create(int width, int height, uint32_t seed) {
    Maze *maze;
    size_t count;
    if (width < 2 || height < 2 || width > INT_MAX / height) {
        return NULL;
    }
    count = (size_t)width * (size_t)height;
    if (count > (size_t)INT_MAX || count > SIZE_MAX / sizeof(int)) {
        return NULL;
    }
    maze = (Maze *)calloc(1U, sizeof(*maze));
    if (maze == NULL) {
        return NULL;
    }
    maze->walls = (uint8_t *)malloc(count);
    maze->generation_seen = (uint8_t *)malloc(count);
    maze->generation_stack = (int *)malloc(count * sizeof(int));
    maze->exploration = (int *)malloc(count * sizeof(int));
    maze->path = (int *)malloc(count * sizeof(int));
    if (maze->walls == NULL || maze->generation_seen == NULL ||
        maze->generation_stack == NULL || maze->exploration == NULL || maze->path == NULL) {
        maze_destroy(maze);
        return NULL;
    }
    maze->width = width;
    maze->height = height;
    maze->count = (int)count;
    maze->start = 0;
    maze->finish = maze->count - 1;
    if (!maze_reset_generation(maze, seed, 0)) {
        maze_destroy(maze);
        return NULL;
    }
    return maze;
}

MAZE_EXPORT void maze_destroy(Maze *maze) {
    if (maze == NULL) {
        return;
    }
    free(maze->walls);
    free(maze->generation_seen);
    free(maze->generation_stack);
    free(maze->exploration);
    free(maze->path);
    free(maze);
}

MAZE_EXPORT int maze_width(const Maze *maze) { return maze != NULL ? maze->width : 0; }
MAZE_EXPORT int maze_height(const Maze *maze) { return maze != NULL ? maze->height : 0; }
MAZE_EXPORT int maze_cell_count(const Maze *maze) { return maze != NULL ? maze->count : 0; }

MAZE_EXPORT int maze_reset_generation(Maze *maze, uint32_t seed, int start_index) {
    if (!valid_cell(maze, start_index)) {
        return 0;
    }
    memset(maze->walls, MAZE_ALL_WALLS, (size_t)maze->count);
    memset(maze->generation_seen, 0, (size_t)maze->count);
    maze->random_state = seed;
    maze->generation_top = 0;
    maze->generation_stack[0] = start_index;
    maze->generation_current = start_index;
    maze->generation_seen[start_index] = 1U;
    maze->generation_visited_count = 1;
    maze->generation_done = maze->count == 1;
    maze_reset_search(maze);
    return 1;
}

MAZE_EXPORT int maze_generate_step(Maze *maze) {
    int candidates[4];
    int candidate_count = 0;
    int direction;
    int current;
    int next;
    if (maze == NULL) {
        return -1;
    }
    if (maze->generation_done) {
        return 0;
    }
    current = maze->generation_stack[maze->generation_top];
    for (direction = 0; direction < 4; ++direction) {
        next = neighbor_index(maze, current, direction);
        if (next >= 0 && maze->generation_seen[next] == 0U) {
            candidates[candidate_count++] = next;
        }
    }
    if (candidate_count > 0) {
        next = candidates[next_random(maze) % (uint32_t)candidate_count];
        open_passage(maze, current, next);
        ++maze->generation_top;
        maze->generation_stack[maze->generation_top] = next;
        maze->generation_seen[next] = 1U;
        ++maze->generation_visited_count;
        maze->generation_current = next;
    } else if (maze->generation_top > 0) {
        --maze->generation_top;
        maze->generation_current = maze->generation_stack[maze->generation_top];
    } else {
        maze->generation_done = 1;
        maze->generation_current = -1;
        return 0;
    }
    return 1;
}

MAZE_EXPORT int maze_generate_all(Maze *maze) {
    int result;
    if (maze == NULL) {
        return 0;
    }
    do {
        result = maze_generate_step(maze);
    } while (result > 0);
    return result == 0 && maze->generation_visited_count == maze->count;
}

MAZE_EXPORT int maze_generation_complete(const Maze *maze) {
    return maze != NULL ? maze->generation_done : 0;
}

MAZE_EXPORT int maze_generation_current(const Maze *maze) {
    return maze != NULL ? maze->generation_current : -1;
}

MAZE_EXPORT int maze_generation_visited(const Maze *maze) {
    return maze != NULL ? maze->generation_visited_count : 0;
}

MAZE_EXPORT int maze_get_walls(const Maze *maze, int cell_index) {
    return valid_cell(maze, cell_index) ? maze->walls[cell_index] : -1;
}

MAZE_EXPORT int maze_set_endpoints(Maze *maze, int start_index, int finish_index) {
    if (!valid_cell(maze, start_index) || !valid_cell(maze, finish_index) ||
        start_index == finish_index) {
        return 0;
    }
    maze->start = start_index;
    maze->finish = finish_index;
    maze_reset_search(maze);
    return 1;
}

MAZE_EXPORT int maze_start(const Maze *maze) { return maze != NULL ? maze->start : -1; }
MAZE_EXPORT int maze_finish(const Maze *maze) { return maze != NULL ? maze->finish : -1; }

MAZE_EXPORT void maze_reset_search(Maze *maze) {
    if (maze != NULL) {
        maze->exploration_count = 0;
        maze->path_count = 0;
        maze->inspected_count = 0;
    }
}

static int reconstruct_path(Maze *maze, const int *parent) {
    int current = maze->finish;
    int count = 0;
    int left;
    int right;
    int temporary;
    while (current >= 0 && count < maze->count) {
        maze->path[count++] = current;
        if (current == maze->start) {
            break;
        }
        current = parent[current];
    }
    if (count == 0 || maze->path[count - 1] != maze->start) {
        maze->path_count = 0;
        return 0;
    }
    left = 0;
    right = count - 1;
    while (left < right) {
        temporary = maze->path[left];
        maze->path[left] = maze->path[right];
        maze->path[right] = temporary;
        ++left;
        --right;
    }
    maze->path_count = count;
    return 1;
}

MAZE_EXPORT int maze_solve(Maze *maze, int algorithm) {
    uint8_t *seen;
    int *parent;
    int *frontier;
    int head = 0;
    int tail = 0;
    int found = 0;
    if (maze == NULL || !maze->generation_done ||
        (algorithm != MAZE_SOLVER_DFS && algorithm != MAZE_SOLVER_BFS)) {
        return 0;
    }
    seen = (uint8_t *)calloc((size_t)maze->count, 1U);
    parent = (int *)malloc((size_t)maze->count * sizeof(int));
    frontier = (int *)malloc((size_t)maze->count * sizeof(int));
    if (seen == NULL || parent == NULL || frontier == NULL) {
        free(seen);
        free(parent);
        free(frontier);
        return 0;
    }
    memset(parent, 0xff, (size_t)maze->count * sizeof(int));
    maze_reset_search(maze);
    frontier[tail++] = maze->start;
    seen[maze->start] = 1U;
    while (head < tail) {
        int current;
        int direction;
        if (algorithm == MAZE_SOLVER_BFS) {
            current = frontier[head++];
        } else {
            current = frontier[--tail];
        }
        maze->exploration[maze->exploration_count++] = current;
        if (current == maze->finish) {
            found = 1;
            break;
        }
        for (direction = 0; direction < 4; ++direction) {
            int neighbor;
            int ordered_direction = algorithm == MAZE_SOLVER_DFS ? 3 - direction : direction;
            if (!passage_is_open(maze, current, ordered_direction)) {
                continue;
            }
            neighbor = neighbor_index(maze, current, ordered_direction);
            if (neighbor >= 0 && seen[neighbor] == 0U) {
                seen[neighbor] = 1U;
                parent[neighbor] = current;
                frontier[tail++] = neighbor;
            }
        }
    }
    maze->inspected_count = maze->exploration_count;
    if (found) {
        found = reconstruct_path(maze, parent);
    }
    free(seen);
    free(parent);
    free(frontier);
    return found;
}

MAZE_EXPORT int maze_exploration_count(const Maze *maze) {
    return maze != NULL ? maze->exploration_count : 0;
}

MAZE_EXPORT int maze_exploration_at(const Maze *maze, int position) {
    return maze != NULL && position >= 0 && position < maze->exploration_count
        ? maze->exploration[position] : -1;
}

MAZE_EXPORT int maze_path_count(const Maze *maze) {
    return maze != NULL ? maze->path_count : 0;
}

MAZE_EXPORT int maze_path_at(const Maze *maze, int position) {
    return maze != NULL && position >= 0 && position < maze->path_count
        ? maze->path[position] : -1;
}

MAZE_EXPORT int maze_inspected_count(const Maze *maze) {
    return maze != NULL ? maze->inspected_count : 0;
}
