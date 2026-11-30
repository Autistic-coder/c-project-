#include "maze.h"

#include <stdio.h>
#include <stdlib.h>

#define REQUIRE(condition) do { \
    if (!(condition)) { \
        fprintf(stderr, "FAIL %s:%d: %s\n", __FILE__, __LINE__, #condition); \
        return 0; \
    } \
} while (0)

static int are_connected(const Maze *maze, int from, int to) {
    int width = maze_width(maze);
    int difference = to - from;
    int walls = maze_get_walls(maze, from);
    if (difference == -width) return (walls & MAZE_WALL_TOP) == 0;
    if (difference == width) return (walls & MAZE_WALL_BOTTOM) == 0;
    if (difference == 1 && from / width == to / width) return (walls & MAZE_WALL_RIGHT) == 0;
    if (difference == -1 && from / width == to / width) return (walls & MAZE_WALL_LEFT) == 0;
    return 0;
}

static int independent_shortest_distance(const Maze *maze, int start, int finish) {
    int count = maze_cell_count(maze);
    int width = maze_width(maze);
    int *queue = (int *)malloc((size_t)count * sizeof(int));
    int *distance = (int *)malloc((size_t)count * sizeof(int));
    int head = 0;
    int tail = 0;
    int result = -1;
    int index;
    REQUIRE(queue != NULL && distance != NULL);
    for (index = 0; index < count; ++index) distance[index] = -1;
    queue[tail++] = start;
    distance[start] = 0;
    while (head < tail) {
        int current = queue[head++];
        int candidates[4] = { current - width, current + 1, current + width, current - 1 };
        int i;
        if (current == finish) {
            result = distance[current];
            break;
        }
        for (i = 0; i < 4; ++i) {
            int next = candidates[i];
            if (next >= 0 && next < count && distance[next] < 0 && are_connected(maze, current, next)) {
                distance[next] = distance[current] + 1;
                queue[tail++] = next;
            }
        }
    }
    free(queue);
    free(distance);
    return result;
}

static int verify_path(const Maze *maze, int start, int finish) {
    int path_count = maze_path_count(maze);
    int i;
    REQUIRE(path_count > 0);
    REQUIRE(maze_path_at(maze, 0) == start);
    REQUIRE(maze_path_at(maze, path_count - 1) == finish);
    for (i = 1; i < path_count; ++i) {
        REQUIRE(are_connected(maze, maze_path_at(maze, i - 1), maze_path_at(maze, i)));
    }
    return 1;
}

static int verify_perfect_maze(Maze *maze) {
    int count = maze_cell_count(maze);
    int width = maze_width(maze);
    int open_edges = 0;
    int index;
    for (index = 0; index < count; ++index) {
        int walls = maze_get_walls(maze, index);
        if (index % width + 1 < width && (walls & MAZE_WALL_RIGHT) == 0) ++open_edges;
        if (index + width < count && (walls & MAZE_WALL_BOTTOM) == 0) ++open_edges;
    }
    REQUIRE(open_edges == count - 1);
    REQUIRE(independent_shortest_distance(maze, 0, count - 1) >= 0);
    return 1;
}

static int run_case(int width, int height, unsigned seed) {
    Maze *maze = maze_create(width, height, seed);
    int count;
    int shortest;
    REQUIRE(maze != NULL);
    REQUIRE(maze_generate_all(maze));
    REQUIRE(maze_generation_complete(maze));
    REQUIRE(maze_generation_visited(maze) == width * height);
    REQUIRE(verify_perfect_maze(maze));
    count = maze_cell_count(maze);
    REQUIRE(maze_set_endpoints(maze, 0, count - 1));
    shortest = independent_shortest_distance(maze, 0, count - 1);
    REQUIRE(shortest >= 0);
    REQUIRE(maze_solve(maze, MAZE_SOLVER_DFS));
    REQUIRE(verify_path(maze, 0, count - 1));
    REQUIRE(maze_solve(maze, MAZE_SOLVER_BFS));
    REQUIRE(verify_path(maze, 0, count - 1));
    REQUIRE(maze_path_count(maze) - 1 == shortest);
    maze_destroy(maze);
    return 1;
}

static int test_reproducible_generation(void) {
    Maze *first = maze_create(17, 13, 424242U);
    Maze *second = maze_create(17, 13, 424242U);
    int index;
    REQUIRE(first != NULL && second != NULL);
    REQUIRE(maze_generate_all(first) && maze_generate_all(second));
    for (index = 0; index < maze_cell_count(first); ++index) {
        REQUIRE(maze_get_walls(first, index) == maze_get_walls(second, index));
    }
    maze_destroy(first);
    maze_destroy(second);
    return 1;
}

int main(void) {
    static const int sizes[][2] = { {17, 13}, {25, 19}, {35, 25} };
    int size_index;
    unsigned seed;
    REQUIRE(test_reproducible_generation());
    for (size_index = 0; size_index < 3; ++size_index) {
        for (seed = 1U; seed <= 100U; ++seed) {
            REQUIRE(run_case(sizes[size_index][0], sizes[size_index][1], seed));
        }
    }
    puts("PASS: 300 seeded mazes across all supported sizes");
    puts("PASS: perfect-maze connectivity and edge count");
    puts("PASS: DFS/BFS reach finish and return valid routes");
    puts("PASS: BFS route matches independent shortest distance");
    return 0;
}
