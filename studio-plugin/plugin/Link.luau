--!strict
-- The connection to the Roshift server. Studio can only call out, so the plugin keeps one request open,
-- the server answers it as soon as the AI wants something, and the answer goes back in a second request
local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Util = require(script.Parent.Util)

local Link = {}
Link.state = "off" -- off, looking or on
Link.changed = nil :: ((string) -> ())?
Link.home = "http://localhost:4780"
Link.config = {} :: { [string]: any } -- what the server says back, like the uploaded icon
Link.info = {} :: { [string]: any } -- what the server is told about this Studio

local RELAY = "RoshiftRelay"
local id = HttpService:GenerateGUID(false)
local run = 0 -- goes up on every connect and disconnect, so an old loop knows it should stop
local relay: RemoteFunction? = nil

local function send(path: string, body: string): string
	local answer = HttpService:RequestAsync({
		Url = Link.home .. path,
		Method = "POST",
		Headers = { ["Content-Type"] = "application/json", ["X-Roshift"] = "plugin" },
		Body = body,
	})
	if not answer.Success then
		error(`The Roshift server answered {answer.StatusCode}`, 0)
	end
	return answer.Body or ""
end

function Link.post(path: string, data: { [string]: any }): any
	data.id = id
	local body = Util.json(data)
	if relay then
		local ok, text = relay:InvokeServer(path, body)
		if not ok then
			error(text, 0)
		end
		return HttpService:JSONDecode(text)
	end
	return HttpService:JSONDecode(send(path, body))
end

local function set(state: string)
	if Link.state ~= state then
		Link.state = state
		if Link.changed then
			Link.changed(state)
		end
	end
end

local function answer(call: any, tools: any)
	local ok, result = pcall(tools.run, call.tool, call.args or {}, call.call, call.reply)
	for try = 1, 3 do -- the result matters, so a short hiccup shouldn't lose it
		local sent = pcall(Link.post, "/plugin/result", { call = call.call, ok = ok, result = if ok then result else nil, error = if ok then nil else Util.why(result) })
		if sent then
			return
		end
		task.wait(try)
	end
	pcall(Link.post, "/plugin/result", { call = call.call, ok = false, error = "Studio finished, but the answer was too big to send back." })
end

function Link.connect(tools: any)
	run += 1
	local mine = run
	set("looking")
	task.spawn(function()
		local misses = 0
		while run == mine do
			local ok, reply = pcall(Link.post, "/plugin/poll", { dm = Util.dataModel(), info = Link.info, fresh = Link.state ~= "on" })
			if run ~= mine then
				return
			end
			if ok and type(reply) == "table" then
				misses = 0
				Link.config = reply.config or Link.config
				set(if reply.paused then "looking" else "on") -- paused: you pressed Disconnect in the dashboard
				for _, call in reply.calls or {} do
					task.spawn(answer, call, tools)
				end
			else
				misses += 1
				if misses > 1 then -- one miss can be a hiccup
					set("looking")
				end
				-- In a playtest the player's side may not be allowed to call out, so it goes through the server's side
				if not relay and Util.dataModel() == "Client" then
					relay = ReplicatedStorage:WaitForChild(RELAY, 3) :: RemoteFunction?
				end
				task.wait(math.min(misses, 3))
			end
		end
	end)
end

function Link.disconnect()
	run += 1
	set("off")
	task.spawn(pcall, Link.post, "/plugin/bye", {})
end

-- Only in the server's side of a playtest. It disappears with the playtest and is never saved in the place
function Link.openRelay()
	local remote = Instance.new("RemoteFunction")
	remote.Name = RELAY
	remote.Archivable = false
	remote.OnServerInvoke = function(_player: Player, path: any, body: any): ...any
		if type(body) ~= "string" or not table.find({ "/plugin/poll", "/plugin/result", "/plugin/part", "/plugin/bye" }, path) then
			return false, "Not allowed"
		end
		return pcall(send, path, body)
	end
	remote.Parent = ReplicatedStorage
end

return Link
