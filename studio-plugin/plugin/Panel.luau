--!strict
-- The little pop-up: the logo, the name, one button, and the version
local AssetService = game:GetService("AssetService")
local TweenService = game:GetService("TweenService")
local Logo = require(script.Parent.Logo)
local Util = require(script.Parent.Util)

local Panel = {}

local BACK, INK, SOFT, FAINT = Color3.fromHex("#0f0f10"), Color3.fromHex("#f4f4f5"), Color3.fromHex("#9a9aa2"), Color3.fromHex("#6d6d75")
local DARK, DARKER, LINE, GREEN = Color3.fromHex("#1c1c1f"), Color3.fromHex("#26262a"), Color3.fromHex("#2f2f34"), Color3.fromHex("#4ade80")
local LOOKS = {
	off = { button = "Connect", words = "Not connected", dot = FAINT },
	looking = { button = "Connecting…", words = "Waiting for your dashboard", dot = SOFT },
	on = { button = "Disconnect", words = "Connected", dot = GREEN },
}

local function make(class: string, props: { [string]: any }, kids: { Instance }?): any
	local inst = Instance.new(class) :: any
	for name, value in props do
		if name ~= "Parent" then
			inst[name] = value
		end
	end
	for _, kid in kids or {} do
		kid.Parent = inst
	end
	if props.Parent then
		inst.Parent = props.Parent
	end
	return inst
end
local function font(weight: Enum.FontWeight): Font
	return Font.new("rbxasset://fonts/families/BuilderSans.json", weight)
end
local function glide(inst: Instance, time: number, goal: { [string]: any })
	TweenService:Create(inst, TweenInfo.new(time, Enum.EasingStyle.Quint, Enum.EasingDirection.Out), goal):Play()
end

-- The logo is kept inside the plugin as pixels, so it shows up without being uploaded first
function Panel.logo(): EditableImage
	local n = Logo.size
	local packed, full = Util.unbase64(Logo.pixels), buffer.create(n * n * 4)
	for i = 0, n * n - 1 do
		local light, solid = buffer.readu8(packed, i * 2), buffer.readu8(packed, i * 2 + 1)
		buffer.writeu32(full, i * 4, solid * 0x1000000 + light * 0x10101)
	end
	local image = AssetService:CreateEditableImage({ Size = Vector2.new(n, n) })
	image:WritePixelsBuffer(Vector2.zero, Vector2.new(n, n), full)
	return image
end

function Panel.new(plugin: Plugin, press: () -> ())
	local window = plugin:CreateDockWidgetPluginGuiAsync("RoshiftPanel", DockWidgetPluginGuiInfo.new(Enum.InitialDockState.Float, true, false, 264, 312, 220, 280))
	window.Title = "Roshift"
	window.Name = "Roshift"
	window.ZIndexBehavior = Enum.ZIndexBehavior.Sibling

	local picture = make("ImageLabel", { Name = "Logo", BackgroundTransparency = 1, Size = UDim2.fromOffset(76, 76), LayoutOrder = 1, ScaleType = Enum.ScaleType.Fit }, { make("UIScale", {}) })
	pcall(function()
		picture.ImageContent = Content.fromObject(Panel.logo())
	end)
	local dot = make("Frame", { Name = "Dot", Size = UDim2.fromOffset(7, 7), BackgroundColor3 = FAINT, BorderSizePixel = 0, LayoutOrder = 1 }, { make("UICorner", { CornerRadius = UDim.new(1, 0) }) })
	local words = make("TextLabel", { Name = "Words", BackgroundTransparency = 1, AutomaticSize = Enum.AutomaticSize.X, Size = UDim2.fromOffset(0, 18), FontFace = font(Enum.FontWeight.Medium), TextSize = 14, TextColor3 = SOFT, TextTruncate = Enum.TextTruncate.AtEnd, LayoutOrder = 2 }, { make("UISizeConstraint", { MaxSize = Vector2.new(190, 18) }) })
	local edge = make("UIStroke", { Color = LINE, Thickness = 1, ApplyStrokeMode = Enum.ApplyStrokeMode.Border, Transparency = 1 })
	local button = make("TextButton", {
		Name = "Connect", AutoButtonColor = false, Size = UDim2.new(1, 0, 0, 42), LayoutOrder = 4, BackgroundColor3 = INK, BorderSizePixel = 0,
		FontFace = font(Enum.FontWeight.SemiBold), TextSize = 16, TextColor3 = BACK, Selectable = true,
	}, { make("UICorner", { CornerRadius = UDim.new(0, 11) }), edge, make("UIScale", {}) })

	local middle = make("Frame", { Name = "Middle", BackgroundTransparency = 1, AnchorPoint = Vector2.new(.5, .5), Position = UDim2.new(.5, 0, .5, -12), Size = UDim2.new(1, -48, 0, 214) }, {
		make("UIListLayout", { HorizontalAlignment = Enum.HorizontalAlignment.Center, SortOrder = Enum.SortOrder.LayoutOrder }),
		make("UISizeConstraint", { MaxSize = Vector2.new(260, 400) }),
		picture,
		make("TextLabel", { Name = "Title", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 46), FontFace = font(Enum.FontWeight.Bold), TextSize = 27, TextColor3 = INK, Text = "Roshift", TextYAlignment = Enum.TextYAlignment.Bottom, LayoutOrder = 2 }),
		make("Frame", { Name = "State", BackgroundTransparency = 1, Size = UDim2.new(1, 0, 0, 50), LayoutOrder = 3 }, {
			make("UIListLayout", { FillDirection = Enum.FillDirection.Horizontal, HorizontalAlignment = Enum.HorizontalAlignment.Center, VerticalAlignment = Enum.VerticalAlignment.Center, Padding = UDim.new(0, 7), SortOrder = Enum.SortOrder.LayoutOrder }),
			make("UIPadding", { PaddingBottom = UDim.new(0, 14) }),
			dot, words,
		}),
		button,
	})
	local root = make("CanvasGroup", { Name = "Root", BackgroundColor3 = BACK, BorderSizePixel = 0, Size = UDim2.fromScale(1, 1) }, {
		middle,
		make("TextLabel", { Name = "Version", BackgroundTransparency = 1, AnchorPoint = Vector2.new(.5, 1), Position = UDim2.new(.5, 0, 1, -14), Size = UDim2.fromOffset(60, 16), FontFace = font(Enum.FontWeight.Medium), TextSize = 13, TextColor3 = FAINT, Text = "V3" }),
	})
	root.Parent = window

	local state, over, pulse, doing = "off", false, nil :: Tween?, nil :: string?
	local function paint(time: number)
		local solid = state == "off"
		glide(button, time, {
			BackgroundColor3 = if solid then (if over then Color3.new(1, 1, 1) else INK) else (if over then DARKER else DARK),
			TextColor3 = if solid then BACK elseif state == "on" then INK else SOFT,
		})
		glide(edge, time, { Transparency = if solid then 1 else 0 })
	end
	local function show(new: string)
		state = new
		local look = LOOKS[new :: "on"]
		button.Text, words.Text = look.button, doing or look.words
		if pulse then
			pulse:Cancel()
			pulse = nil
		end
		dot.BackgroundTransparency = 0
		glide(dot, .3, { BackgroundColor3 = look.dot })
		if new == "looking" then -- the dot breathes while it looks for the dashboard
			local breathe = TweenService:Create(dot, TweenInfo.new(.8, Enum.EasingStyle.Sine, Enum.EasingDirection.InOut, -1, true), { BackgroundTransparency = .8 })
			breathe:Play()
			pulse = breathe
		elseif new == "on" then -- a small bounce when it connects
			picture.UIScale.Scale = .9
			TweenService:Create(picture.UIScale, TweenInfo.new(.5, Enum.EasingStyle.Back, Enum.EasingDirection.Out), { Scale = 1 }):Play()
		end
		paint(.25)
	end

	button.MouseEnter:Connect(function()
		over = true
		paint(.15)
	end)
	button.MouseLeave:Connect(function()
		over = false
		glide(button.UIScale, .15, { Scale = 1 })
		paint(.2)
	end)
	button.MouseButton1Down:Connect(function()
		glide(button.UIScale, .1, { Scale = .97 })
	end)
	button.MouseButton1Up:Connect(function()
		glide(button.UIScale, .2, { Scale = 1 })
	end)
	button.Activated:Connect(press)
	local function busy(text: string?) -- what is coming in right now, in place of "Connected"
		doing = text
		words.Text = text or LOOKS[state :: "on"].words
	end
	show("off")
	return { window = window, show = show, busy = busy }
end

return Panel
