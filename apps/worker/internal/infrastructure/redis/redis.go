package redis

import (
	"context"
	"time"

	"github.com/PranayDhanke/hookpilot/internal/config"
	"github.com/redis/go-redis/v9"
)

// function to connect with the database
func ConnectRedis(cfg config.RedisConfig) (*redis.Client, error) {
	//parse the redis url for connection
	rOPtion, err := redis.ParseURL(cfg.URL)
	if err != nil {
		return nil, err
	}

	//connect the redis
	rClient := redis.NewClient(rOPtion)

	//context for the redis ping
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	//ping the redis connection
	status := rClient.Ping(ctx)

	//check the ping error
	if status.Err() != nil {
		return nil, status.Err()
	}

	//return the redis client
	return rClient, nil
}
